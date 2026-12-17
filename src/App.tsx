import { useEffect, useRef, useState } from 'react';
import { CameraCaptureModal } from './components/CameraCaptureModal';
import { HistoryView } from './components/HistoryView';
import { InspectionCanvas } from './components/InspectionCanvas';
import { InspectorPanel } from './components/InspectorPanel';
import { SAMPLE_PHOTOS } from './data/samples';
import type {
  CountAnalysisResult,
  DetectedObject,
  GranularityMode,
  HistoryEntry,
  OverlayStyle,
  SamplePhoto,
} from './types';
import {
  prepareImageFromFile,
  prepareImageFromSource,
  prepareImageFromUrl,
  type PreparedImage,
} from './utils/imagePrep';

const HISTORY_STORAGE_KEY = 'countlens_history_v1';

function loadStoredHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeView, setActiveView] = useState<'workspace' | 'history'>('workspace');
  const [image, setImage] = useState<PreparedImage | null>(null);
  const [imageTitle, setImageTitle] = useState<string>('Uploaded Photo');

  const [focusPrompt, setFocusPrompt] = useState<string>('');
  const [granularity, setGranularity] = useState<GranularityMode>('variants');
  const [overlayStyle, setOverlayStyle] = useState<OverlayStyle>('boxes');

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CountAnalysisResult | null>(null);

  const [hoveredCategoryId, setHoveredCategoryId] = useState<string | null>(null);
  const [hoveredDetectionId, setHoveredDetectionId] = useState<string | null>(null);
  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(null);
  const [addPinCategoryId, setAddPinCategoryId] = useState<string | null>(null);

  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadStoredHistory());

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 12)));
    } catch {
      // Ignore quota exceeded errors silently
    }
  }, [history]);

  const onPasteFileRef = useRef<(file: File) => Promise<void>>(async () => {});
  onPasteFileRef.current = handleLoadFile;

  // Global clipboard paste listener so users can paste screenshots/photos directly
  useEffect(() => {
    function handlePaste(e: ClipboardEvent) {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            void onPasteFileRef.current(file);
            break;
          }
        }
      }
    }
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  async function runCountAnalysis(
    prepared: PreparedImage,
    title: string,
    promptOverride?: string,
    granularityOverride?: GranularityMode
  ) {
    setIsAnalyzing(true);
    setError(null);
    setSelectedDetectionId(null);
    setAddPinCategoryId(null);

    try {
      const res = await fetch('/api/count', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: prepared.base64,
          mimeType: prepared.mimeType,
          focusPrompt: promptOverride ?? focusPrompt,
          granularity: granularityOverride ?? granularity,
        }),
      });

      const rawText = await res.text();
      let payload: (CountAnalysisResult & { error?: string }) | null = null;
      try {
        payload = JSON.parse(rawText) as CountAnalysisResult & { error?: string };
      } catch {
        payload = null;
      }

      if (!res.ok || !payload) {
        throw new Error(
          payload?.error ||
            (res.status === 503
              ? 'The vision service is temporarily busy due to high demand. Please try again in a moment.'
              : 'Failed to count objects in photo.')
        );
      }

      setResult(payload);

      const totalCount =
        payload.detections.length > 0
          ? payload.detections.length
          : payload.categories.reduce((acc, c) => acc + c.estimatedTotal, 0);

      const entry: HistoryEntry = {
        id: `hist_${Date.now()}`,
        title,
        thumbnailUrl: prepared.thumbnailUrl,
        totalCount,
        categoryCount: payload.categories.length,
        createdAt: new Date().toISOString(),
        result: payload,
      };
      setHistory((prev) => [entry, ...prev].slice(0, 12));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unexpected error analyzing image.');
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function handleLoadFile(file: File) {
    try {
      setError(null);
      setActiveView('workspace');
      const prepared = await prepareImageFromFile(file);
      const cleanName = file.name.replace(/\.[^/.]+$/, '') || 'Uploaded Photo';
      setImage(prepared);
      setImageTitle(cleanName);
      setResult(null);
      await runCountAnalysis(prepared, cleanName);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to read image file.');
    }
  }

  async function handleCaptureDataUrl(dataUrl: string) {
    try {
      setError(null);
      setActiveView('workspace');
      const prepared = await prepareImageFromSource(dataUrl);
      const title = `Camera Capture ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      setImage(prepared);
      setImageTitle(title);
      setResult(null);
      await runCountAnalysis(prepared, title);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to process captured photo.');
    }
  }

  async function handleSelectSample(sample: SamplePhoto) {
    try {
      setError(null);
      setActiveView('workspace');
      const prepared = await prepareImageFromUrl(sample.imageUrl);
      setImage(prepared);
      setImageTitle(sample.title);
      setFocusPrompt(sample.defaultPrompt);
      setResult(null);
      await runCountAnalysis(prepared, sample.title, sample.defaultPrompt, granularity);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load sample photo.');
    }
  }

  function handleClearPhoto() {
    setImage(null);
    setResult(null);
    setError(null);
    setSelectedDetectionId(null);
    setAddPinCategoryId(null);
  }

  function handleToggleCategoryVisibility(categoryId: string) {
    setResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === categoryId ? { ...c, visible: !c.visible } : c
        ),
      };
    });
  }

  function handleAddManualDetection(xNorm: number, yNorm: number, categoryId: string) {
    setResult((prev) => {
      if (!prev) return prev;
      const cat = prev.categories.find((c) => c.id === categoryId);
      const nextIndex = prev.detections.length + 1;
      const boxHalf = 28;
      const newDet: DetectedObject = {
        id: `det_manual_${Date.now()}`,
        index: nextIndex,
        categoryId,
        label: cat?.name ?? 'Manual Item',
        ymin: Math.max(0, yNorm - boxHalf),
        xmin: Math.max(0, xNorm - boxHalf),
        ymax: Math.min(1000, yNorm + boxHalf),
        xmax: Math.min(1000, xNorm + boxHalf),
        confidence: 'high',
        note: 'Added manually',
        isManual: true,
      };
      return {
        ...prev,
        detections: [...prev.detections, newDet],
      };
    });
  }

  function handleDeleteDetection(detectionId: string) {
    setResult((prev) => {
      if (!prev) return prev;
      const remaining = prev.detections
        .filter((d) => d.id !== detectionId)
        .map((d, idx) => ({ ...d, index: idx + 1 }));
      return {
        ...prev,
        detections: remaining,
      };
    });
  }

  function handleReassignDetection(detectionId: string, newCategoryId: string) {
    setResult((prev) => {
      if (!prev) return prev;
      const targetCat = prev.categories.find((c) => c.id === newCategoryId);
      return {
        ...prev,
        detections: prev.detections.map((d) =>
          d.id === detectionId
            ? {
                ...d,
                categoryId: newCategoryId,
                label: targetCat?.name ?? d.label,
              }
            : d
        ),
      };
    });
  }

  async function handleLoadHistoryEntry(entry: HistoryEntry) {
    try {
      const prepared = await prepareImageFromSource(entry.thumbnailUrl);
      setImage(prepared);
      setImageTitle(entry.title);
      setFocusPrompt(entry.result.focusPrompt);
      setGranularity(entry.result.granularity);
      setResult(entry.result);
      setError(null);
      setActiveView('workspace');
    } catch {
      setError('Could not restore stored preview image.');
    }
  }

  function handleNavigateToSamples() {
    setActiveView('workspace');
    if (image) {
      handleClearPhoto();
    }
    setTimeout(() => {
      document.getElementById('sample-sets')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            void handleLoadFile(file);
          }
          e.target.value = '';
        }}
      />

      {/* Strict 3-Zone Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-4 md:px-6 h-14 flex items-center justify-between gap-3 sm:gap-6 md:gap-8">
          <button
            type="button"
            onClick={() => setActiveView('workspace')}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
          >
            CountLens
          </button>

          <nav className="flex items-center gap-3 sm:gap-5 md:gap-6 text-xs md:text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveView('workspace')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                activeView === 'workspace' ? 'text-slate-900 underline underline-offset-4 decoration-blue-600 decoration-2' : ''
              }`}
            >
              Workspace
            </button>
            <button
              type="button"
              onClick={handleNavigateToSamples}
              className="hidden sm:inline-block whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              Samples
            </button>
            <button
              type="button"
              onClick={() => setActiveView('history')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                activeView === 'history' ? 'text-slate-900 underline underline-offset-4 decoration-blue-600 decoration-2' : ''
              }`}
            >
              Saved ({history.length})
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
            >
              <span className="sm:hidden">Upload</span>
              <span className="hidden sm:inline">Upload Photo</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 md:px-6 py-6">
        {activeView === 'history' ? (
          <HistoryView
            entries={history}
            onLoadEntry={(entry) => void handleLoadHistoryEntry(entry)}
            onDeleteEntry={(id) =>
              setHistory((prev) => prev.filter((item) => item.id !== id))
            }
            onClearAll={() => setHistory([])}
            onBackToWorkspace={() => setActiveView('workspace')}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8">
              <InspectionCanvas
                imageDataUrl={image?.dataUrl ?? null}
                imageWidth={image?.width ?? 1200}
                imageHeight={image?.height ?? 900}
                imageTitle={imageTitle}
                isAnalyzing={isAnalyzing}
                result={result}
                samples={SAMPLE_PHOTOS}
                overlayStyle={overlayStyle}
                onOverlayStyleChange={setOverlayStyle}
                hoveredCategoryId={hoveredCategoryId}
                hoveredDetectionId={hoveredDetectionId}
                selectedDetectionId={selectedDetectionId}
                onHoverDetection={setHoveredDetectionId}
                onSelectDetection={setSelectedDetectionId}
                addPinCategoryId={addPinCategoryId}
                onSetAddPinCategoryId={setAddPinCategoryId}
                onAddManualDetection={handleAddManualDetection}
                onDeleteDetection={handleDeleteDetection}
                onReassignDetection={handleReassignDetection}
                onPickFile={() => fileInputRef.current?.click()}
                onDropFile={(file) => void handleLoadFile(file)}
                onOpenCamera={() => setCameraOpen(true)}
                onSelectSample={(sample) => void handleSelectSample(sample)}
                onClearPhoto={handleClearPhoto}
              />
            </div>

            <div className="lg:col-span-4">
              <InspectorPanel
                hasImage={Boolean(image)}
                isAnalyzing={isAnalyzing}
                error={error}
                focusPrompt={focusPrompt}
                onFocusPromptChange={setFocusPrompt}
                granularity={granularity}
                onGranularityChange={setGranularity}
                onAnalyze={() => {
                  if (image) {
                    void runCountAnalysis(image, imageTitle);
                  }
                }}
                result={result}
                hoveredCategoryId={hoveredCategoryId}
                onHoverCategory={setHoveredCategoryId}
                onToggleCategoryVisibility={handleToggleCategoryVisibility}
                onHoverDetection={setHoveredDetectionId}
                onSelectDetection={setSelectedDetectionId}
                selectedDetectionId={selectedDetectionId}
                onDeleteDetection={handleDeleteDetection}
                onReassignDetection={handleReassignDetection}
              />
            </div>
          </div>
        )}
      </main>

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(dataUrl) => void handleCaptureDataUrl(dataUrl)}
      />
    </div>
  );
}
