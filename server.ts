import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { GenerateContentResponse } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CATEGORY_PALETTE = [
  '#2563EB', // Cobalt
  '#D97706', // Amber
  '#059669', // Emerald
  '#DC2626', // Crimson
  '#7C3AED', // Violet
  '#0891B2', // Cyan
  '#DB2777', // Rose
  '#4F46E5', // Indigo
  '#65A30D', // Lime
  '#EA580C', // Orange
];

const CATEGORY_CODES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface RawCategory {
  id?: string;
  name?: string;
  distinguishingFeatures?: string;
  estimatedTotal?: number;
}

interface RawDetection {
  categoryId?: string;
  label?: string;
  ymin?: number;
  xmin?: number;
  ymax?: number;
  xmax?: number;
  confidence?: string;
  note?: string;
}

interface RawCountResponse {
  sceneSummary?: string;
  differentiationBasis?: string;
  countingNotes?: string;
  categories?: RawCategory[];
  detections?: RawDetection[];
}

function clampCoord(val: unknown, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(0, Math.min(1000, n));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractErrorDetails(err: unknown): { status: number; message: string; isTransient: boolean } {
  const rawMessage = err instanceof Error ? err.message : String(err ?? 'Failed to analyze image.');
  let parsedCode: number | undefined;
  let parsedStatus = '';
  let parsedMessage = rawMessage;

  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const obj = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: { code?: number; message?: string; status?: string };
        code?: number;
        message?: string;
        status?: string;
      };
      const inner = obj.error ?? obj;
      if (typeof inner.code === 'number') parsedCode = inner.code;
      if (typeof inner.status === 'string') parsedStatus = inner.status;
      if (typeof inner.message === 'string' && inner.message.trim()) {
        parsedMessage = inner.message.trim();
      }
    } catch {
      // Keep rawMessage if JSON extraction fails
    }
  }

  const upper = `${rawMessage} ${parsedStatus}`.toUpperCase();
  const isInvalidKey = upper.includes('API_KEY_INVALID') || upper.includes('PERMISSION_DENIED');
  const isRateLimited = parsedCode === 429 || upper.includes('RESOURCE_EXHAUSTED');
  const isUnavailable =
    parsedCode === 503 ||
    parsedCode === 502 ||
    parsedCode === 504 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED');

  if (isInvalidKey) {
    return {
      status: 403,
      message: 'API key is missing or invalid. Please check your key in Settings > Secrets.',
      isTransient: false,
    };
  }
  if (isUnavailable) {
    return {
      status: 503,
      message: 'The vision service is temporarily busy due to high demand. Please try again in a moment.',
      isTransient: true,
    };
  }
  if (isRateLimited) {
    return {
      status: 429,
      message: 'Rate limit reached temporarily. Please wait a few seconds and try again.',
      isTransient: true,
    };
  }

  return {
    status: parsedCode && parsedCode >= 400 && parsedCode < 600 ? parsedCode : 500,
    message: parsedMessage,
    isTransient: false,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/count', async (req, res) => {
    try {
      const body = req.body as {
        imageBase64?: string;
        mimeType?: string;
        focusPrompt?: string;
        granularity?: 'variants' | 'types';
      };

      const rawImage = body?.imageBase64?.trim();
      if (!rawImage) {
        res.status(400).json({ error: 'Please provide an image to analyze.' });
        return;
      }

      const base64Data = rawImage.includes(',') ? rawImage.split(',')[1] : rawImage;
      const mimeType = body.mimeType && body.mimeType.startsWith('image/')
        ? body.mimeType
        : 'image/jpeg';
      const granularity = body.granularity === 'types' ? 'types' : 'variants';
      const focusPrompt = (body.focusPrompt ?? '').trim();

      const granularityInstruction =
        granularity === 'variants'
          ? 'Differentiate objects finely into specific distinct variants (for example, separating by color, material, size, face value, ripeness, or distinct markings — not just generic parent class).'
          : 'Group objects into clean broad item types (for example, separating nuts vs bolts vs washers without splitting minor cosmetic variations).';

      const userFocusInstruction = focusPrompt
        ? `User's specific counting & differentiation instruction: "${focusPrompt}". Follow this instruction strictly when deciding what to count and how to separate categories.`
        : 'Identify all distinct countable foreground objects in the photo and separate them into meaningful, mutually exclusive categories.';

      const prompt = [
        'You are an optical precision object counter and visual classifier.',
        'Analyze the attached photo carefully, scanning row-by-row from top-left to bottom-right so no visible item is skipped or double-counted.',
        granularityInstruction,
        userFocusInstruction,
        'Rules:',
        '1. Create mutually exclusive categories so every counted item belongs to exactly one category.',
        '2. For EVERY individual counted object (up to 150 objects), emit a detection entry with accurate normalized bounding box coordinates [ymin, xmin, ymax, xmax] on a 0 to 1000 scale (0,0 is top-left, 1000,1000 is bottom-right).',
        '3. Do not count shadows, reflections, or background surface textures as objects.',
        '4. Make sure categories[].estimatedTotal accurately reflects the count of items in that category.',
        '5. For each category, clearly explain in distinguishingFeatures what visual cues separate it from the other categories.',
      ].join('\n');

      const ai = getGeminiClient();

      const countSchema = {
        type: Type.OBJECT,
        properties: {
          sceneSummary: {
            type: Type.STRING,
            description: 'One-sentence factual summary of the objects shown in the photo.',
          },
          differentiationBasis: {
            type: Type.STRING,
            description: 'Short phrase describing the criteria used to separate categories (e.g. Material, shape, and color).',
          },
          countingNotes: {
            type: Type.STRING,
            description: 'Brief note about spacing, occlusion, or edge items observed during counting.',
          },
          categories: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                name: { type: Type.STRING },
                distinguishingFeatures: { type: Type.STRING },
                estimatedTotal: { type: Type.INTEGER },
              },
              required: ['id', 'name', 'distinguishingFeatures', 'estimatedTotal'],
            },
          },
          detections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                categoryId: { type: Type.STRING },
                label: { type: Type.STRING },
                ymin: { type: Type.INTEGER },
                xmin: { type: Type.INTEGER },
                ymax: { type: Type.INTEGER },
                xmax: { type: Type.INTEGER },
                confidence: { type: Type.STRING },
                note: { type: Type.STRING },
              },
              required: ['categoryId', 'label', 'ymin', 'xmin', 'ymax', 'xmax', 'confidence'],
            },
          },
        },
        required: ['sceneSummary', 'differentiationBasis', 'countingNotes', 'categories', 'detections'],
      };

      const contentsPayload = {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          { text: prompt },
        ],
      };

      const attempts: Array<{ model: string; useThinking: boolean; delayMs: number }> = [
        { model: 'gemini-4-hydrogen', useThinking: true, delayMs: 0 },
        { model: 'gemini-4-hydrogen', useThinking: true, delayMs: 900 },
        { model: 'gemini-3.5-flash-lite', useThinking: false, delayMs: 600 },
      ];

      let response: GenerateContentResponse | null = null;
      let lastError: unknown = null;

      for (const attempt of attempts) {
        if (attempt.delayMs > 0) {
          await sleep(attempt.delayMs);
        }
        try {
          response = await ai.models.generateContent({
            model: attempt.model,
            contents: contentsPayload,
            config: {
              ...(attempt.useThinking
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: countSchema,
            },
          });
          lastError = null;
          break;
        } catch (attemptErr: unknown) {
          lastError = attemptErr;
          const details = extractErrorDetails(attemptErr);
          if (!details.isTransient) {
            throw attemptErr;
          }
          console.warn(
            `Transient error from ${attempt.model} (status ${details.status}), retrying...`
          );
        }
      }

      if (!response) {
        throw lastError ?? new Error('Unable to reach vision service.');
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'The model returned an empty analysis.' });
        return;
      }

      const parsed = JSON.parse(rawText) as RawCountResponse;

      const rawCategories = Array.isArray(parsed.categories) ? parsed.categories : [];
      const categories = rawCategories.map((cat, idx) => ({
        id: (cat.id && String(cat.id).trim()) || `cat_${idx + 1}`,
        code: CATEGORY_CODES[idx % CATEGORY_CODES.length],
        name: (cat.name && String(cat.name).trim()) || `Group ${idx + 1}`,
        distinguishingFeatures:
          (cat.distinguishingFeatures && String(cat.distinguishingFeatures).trim()) ||
          'Distinct visual appearance',
        color: CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length],
        estimatedTotal:
          typeof cat.estimatedTotal === 'number' && cat.estimatedTotal >= 0
            ? Math.round(cat.estimatedTotal)
            : 0,
        visible: true,
      }));

      const categoryIds = new Set(categories.map((c) => c.id));
      const fallbackCategoryId = categories[0]?.id ?? 'cat_1';

      const rawDetections = Array.isArray(parsed.detections) ? parsed.detections : [];
      const detections = rawDetections.map((det, idx) => {
        const ymin = clampCoord(det.ymin, 0);
        const xmin = clampCoord(det.xmin, 0);
        const ymax = Math.max(ymin + 10, clampCoord(det.ymax, ymin + 40));
        const xmax = Math.max(xmin + 10, clampCoord(det.xmax, xmin + 40));
        const catId = det.categoryId && categoryIds.has(det.categoryId)
          ? det.categoryId
          : fallbackCategoryId;
        const confRaw = String(det.confidence ?? 'high').toLowerCase();
        const confidence: 'high' | 'medium' | 'low' =
          confRaw === 'low' ? 'low' : confRaw === 'medium' ? 'medium' : 'high';

        return {
          id: `det_${Date.now()}_${idx + 1}`,
          index: idx + 1,
          categoryId: catId,
          label: (det.label && String(det.label).trim()) || 'Detected item',
          ymin,
          xmin,
          ymax: Math.min(1000, ymax),
          xmax: Math.min(1000, xmax),
          confidence,
          note: (det.note && String(det.note).trim()) || '',
          isManual: false,
        };
      });

      // Ensure every category that has detections exists and sync estimatedTotal if detections were returned
      if (categories.length === 0 && detections.length > 0) {
        categories.push({
          id: 'cat_1',
          code: 'A',
          name: 'Detected Objects',
          distinguishingFeatures: 'Primary foreground items',
          color: CATEGORY_PALETTE[0],
          estimatedTotal: detections.length,
          visible: true,
        });
      }

      res.json({
        sceneSummary: parsed.sceneSummary || 'Photo analyzed.',
        differentiationBasis: parsed.differentiationBasis || 'Visual type and attributes',
        countingNotes: parsed.countingNotes || '',
        categories,
        detections,
        analyzedAt: new Date().toISOString(),
        granularity,
        focusPrompt,
      });
    } catch (err: unknown) {
      console.error('Count API error:', err);
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CountLens server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
