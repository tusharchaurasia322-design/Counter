import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Play,
  Search,
  Trash2,
} from 'lucide-react';
import type { CountAnalysisResult, GranularityMode } from '../types';

interface InspectorPanelProps {
  hasImage: boolean;
  isAnalyzing: boolean;
  error: string | null;
  focusPrompt: string;
  onFocusPromptChange: (val: string) => void;
  granularity: GranularityMode;
  onGranularityChange: (mode: GranularityMode) => void;
  onAnalyze: () => void;
  result: CountAnalysisResult | null;
  hoveredCategoryId: string | null;
  onHoverCategory: (id: string | null) => void;
  onToggleCategoryVisibility: (id: string) => void;
  onHoverDetection: (id: string | null) => void;
  onSelectDetection: (id: string | null) => void;
  selectedDetectionId: string | null;
  onDeleteDetection: (id: string) => void;
  onReassignDetection: (id: string, categoryId: string) => void;
}

const PROMPT_PRESETS = [
  'Count by color and type',
  'Separate sizes and variants',
  'Only count foreground items',
];

export function InspectorPanel({
  hasImage,
  isAnalyzing,
  error,
  focusPrompt,
  onFocusPromptChange,
  granularity,
  onGranularityChange,
  onAnalyze,
  result,
  hoveredCategoryId,
  onHoverCategory,
  onToggleCategoryVisibility,
  onHoverDetection,
  onSelectDetection,
  selectedDetectionId,
  onDeleteDetection,
  onReassignDetection,
}: InspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<'categories' | 'items'>('categories');
  const [itemSearch, setItemSearch] = useState('');
  const [copied, setCopied] = useState(false);

  const categoryCounts = new Map<string, number>();
  if (result) {
    for (const cat of result.categories) {
      const detCount = result.detections.filter((d) => d.categoryId === cat.id).length;
      categoryCounts.set(cat.id, result.detections.length > 0 ? detCount : cat.estimatedTotal);
    }
  }

  const totalCount = result
    ? result.detections.length > 0
      ? result.detections.length
      : result.categories.reduce((acc, c) => acc + c.estimatedTotal, 0)
    : 0;

  function handleCopySummary() {
    if (!result) return;
    const lines = [
      `Total Count: ${totalCount} items across ${result.categories.length} categories`,
      `Summary: ${result.sceneSummary}`,
      `Differentiation Basis: ${result.differentiationBasis}`,
      '',
      'Breakdown:',
      ...result.categories.map((cat) => {
        const count = categoryCounts.get(cat.id) ?? 0;
        const pct = totalCount > 0 ? ((count / totalCount) * 100).toFixed(1) : '0.0';
        return `- [${cat.code}] ${cat.name}: ${count} (${pct}%) — ${cat.distinguishingFeatures}`;
      }),
    ];
    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }

  function handleExportCsv() {
    if (!result) return;
    const catMap = new Map(result.categories.map((c) => [c.id, c]));
    const escapeCsv = (val: string | number) => {
      const s = String(val);
      return `"${s.replace(/"/g, '""')}"`;
    };

    const rows: string[] = [
      ['Section', 'Code', 'Category', 'Item Label', 'Confidence', 'Notes', 'Count / Coordinates'].join(','),
    ];

    for (const cat of result.categories) {
      const count = categoryCounts.get(cat.id) ?? 0;
      rows.push(
        [
          'Category Summary',
          cat.code,
          cat.name,
          '',
          '',
          cat.distinguishingFeatures,
          count,
        ]
          .map(escapeCsv)
          .join(',')
      );
    }

    for (const det of result.detections) {
      const cat = catMap.get(det.categoryId);
      rows.push(
        [
          'Item Detection',
          `${cat?.code ?? 'A'}${det.index}`,
          cat?.name ?? 'Unknown',
          det.label,
          det.confidence,
          det.note,
          `[${det.xmin},${det.ymin},${det.xmax},${det.ymax}]`,
        ]
          .map(escapeCsv)
          .join(',')
      );
    }

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `countlens-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const filteredDetections = (result?.detections ?? []).filter((det) => {
    if (!itemSearch.trim()) return true;
    const q = itemSearch.toLowerCase();
    const cat = result?.categories.find((c) => c.id === det.categoryId);
    return (
      det.label.toLowerCase().includes(q) ||
      det.note.toLowerCase().includes(q) ||
      (cat?.name.toLowerCase().includes(q) ?? false)
    );
  });

  return (
    <aside className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
      {/* Control Section */}
      <div className="p-4 border-b border-slate-200 space-y-3.5">
        <div>
          <label
            htmlFor="focus-prompt"
            className="block text-xs font-semibold text-slate-900 mb-1.5"
          >
            Counting & differentiation focus
          </label>
          <input
            id="focus-prompt"
            type="text"
            value={focusPrompt}
            onChange={(e) => onFocusPromptChange(e.target.value)}
            placeholder="Optional: e.g., Separate ripe vs unripe apples"
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-blue-600 transition-colors"
          />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2">
            {PROMPT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onFocusPromptChange(preset)}
                className="text-xs text-slate-500 hover:text-blue-700 underline decoration-slate-300 underline-offset-2 transition-colors whitespace-nowrap"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Grouping
          </span>
          <div
            className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200"
            role="group"
            aria-label="Differentiation granularity"
          >
            <button
              type="button"
              onClick={() => onGranularityChange('variants')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                granularity === 'variants'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Detailed Variants
            </button>
            <button
              type="button"
              onClick={() => onGranularityChange('types')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                granularity === 'types'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Broad Types
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onAnalyze}
          disabled={!hasImage || isAnalyzing}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
        >
          <Play className="w-4 h-4" />
          <span>{isAnalyzing ? 'Analyzing Photo...' : result ? 'Recount Photo' : 'Count & Differentiate'}</span>
        </button>

        {error && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2.5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs leading-relaxed"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span className="break-words">{error}</span>
            </div>
            {hasImage && !isAnalyzing && (
              <button
                type="button"
                onClick={onAnalyze}
                className="px-2.5 py-1 text-xs font-semibold text-rose-800 bg-white border border-rose-300 hover:bg-rose-100 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Try Again
              </button>
            )}
          </div>
        )}
      </div>

      {/* Results Section */}
      {!result ? (
        <div className="p-6 flex-1 flex flex-col items-center justify-center text-center min-h-[260px]">
          <p className="text-sm font-medium text-slate-800 mb-1">
            {hasImage ? 'Ready to count objects' : 'No photo loaded'}
          </p>
          <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
            {hasImage
              ? 'Click Count & Differentiate above to detect items, separate variants, and place spatial markers.'
              : 'Upload a photo, capture with your camera, or choose one of the sample sets to begin.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col flex-1 min-h-0">
          {/* Quantitative Readout */}
          <div className="p-4 border-b border-slate-200 bg-slate-50/50">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-slate-500">Total Detected</div>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-3xl font-bold font-mono tabular-nums text-slate-900">
                    {totalCount}
                  </span>
                  <span className="text-xs text-slate-500">
                    items · {result.categories.length}{' '}
                    {result.categories.length === 1 ? 'group' : 'groups'}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">Basis</div>
                <div className="text-xs font-medium text-slate-800 max-w-[170px] truncate" title={result.differentiationBasis}>
                  {result.differentiationBasis}
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">
              {result.sceneSummary}
            </p>
            {result.countingNotes && (
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Note: {result.countingNotes}
              </p>
            )}
          </div>

          {/* Sub-navigation Tabs */}
          <div className="flex items-center justify-between px-4 py-2 border-b border-slate-200">
            <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab('categories')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'categories'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Categories ({result.categories.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('items')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === 'items'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Item List ({result.detections.length})
              </button>
            </div>
          </div>

          {/* Tab Content */}
          <div className="flex-1 overflow-y-auto max-h-[380px]">
            {activeTab === 'categories' ? (
              <div className="divide-y divide-slate-100">
                {result.categories.map((cat) => {
                  const count = categoryCounts.get(cat.id) ?? 0;
                  const share = totalCount > 0 ? (count / totalCount) * 100 : 0;
                  const isHovered = hoveredCategoryId === cat.id;

                  return (
                    <div
                      key={cat.id}
                      onMouseEnter={() => onHoverCategory(cat.id)}
                      onMouseLeave={() => onHoverCategory(null)}
                      className={`px-4 py-3 transition-colors ${
                        isHovered ? 'bg-slate-50' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            style={{ backgroundColor: cat.color }}
                            className="w-5 h-5 rounded-xs text-[11px] font-mono font-bold text-white flex items-center justify-center shrink-0 mt-0.5"
                          >
                            {cat.code}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 truncate">
                              {cat.name}
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                              {cat.distinguishingFeatures}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <div className="text-right">
                            <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                              {count}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-500">
                              {share.toFixed(1)}%
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleCategoryVisibility(cat.id)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                            aria-label={cat.visible ? `Hide ${cat.name} markers` : `Show ${cat.name} markers`}
                            title={cat.visible ? 'Hide markers' : 'Show markers'}
                          >
                            {cat.visible ? (
                              <Eye className="w-4 h-4" />
                            ) : (
                              <EyeOff className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-xs overflow-hidden">
                        <div
                          style={{
                            width: `${Math.min(100, share)}%`,
                            backgroundColor: cat.color,
                          }}
                          className="h-full transition-[width] duration-200"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div>
                <div className="p-3 border-b border-slate-100 sticky top-0 bg-white z-10">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={itemSearch}
                      onChange={(e) => setItemSearch(e.target.value)}
                      placeholder="Filter detected items..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                {filteredDetections.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    No matching items found.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {filteredDetections.map((det) => {
                      const cat = result.categories.find((c) => c.id === det.categoryId);
                      const isSelected = selectedDetectionId === det.id;

                      return (
                        <div
                          key={det.id}
                          onMouseEnter={() => onHoverDetection(det.id)}
                          onMouseLeave={() => onHoverDetection(null)}
                          onClick={() => onSelectDetection(isSelected ? null : det.id)}
                          className={`px-3.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              style={{ backgroundColor: cat?.color ?? '#2563EB' }}
                              className="px-1.5 py-0.5 rounded-xs text-[10px] font-mono font-semibold text-white shrink-0"
                            >
                              {cat?.code ?? 'A'}
                              {det.index}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-900 truncate">
                                {det.label}
                              </div>
                              {det.note && (
                                <div className="text-[11px] text-slate-500 truncate">
                                  {det.note}
                                </div>
                              )}
                            </div>
                          </div>

                          <div
                            className="flex items-center gap-1.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {result.categories.length > 1 && (
                              <select
                                aria-label={`Group for item ${det.index}`}
                                value={det.categoryId}
                                onChange={(e) =>
                                  onReassignDetection(det.id, e.target.value)
                                }
                                className="text-[11px] bg-slate-50 border border-slate-200 rounded px-1.5 py-1 text-slate-700 max-w-[100px]"
                              >
                                {result.categories.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.code}. {c.name}
                                  </option>
                                ))}
                              </select>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteDetection(det.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                              aria-label={`Remove item ${det.index}`}
                              title="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Export Footer */}
          <div className="p-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handleCopySummary}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Summary</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
