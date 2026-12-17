import { useState, type DragEvent, type MouseEvent } from 'react';
import {
  Camera,
  Crosshair,
  ImagePlus,
  Minus,
  MousePointer,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CategorySummary,
  CountAnalysisResult,
  DetectedObject,
  OverlayStyle,
  SamplePhoto,
} from '../types';

interface InspectionCanvasProps {
  imageDataUrl: string | null;
  imageWidth: number;
  imageHeight: number;
  imageTitle: string;
  isAnalyzing: boolean;
  result: CountAnalysisResult | null;
  samples: SamplePhoto[];
  overlayStyle: OverlayStyle;
  onOverlayStyleChange: (style: OverlayStyle) => void;
  hoveredCategoryId: string | null;
  hoveredDetectionId: string | null;
  selectedDetectionId: string | null;
  onHoverDetection: (id: string | null) => void;
  onSelectDetection: (id: string | null) => void;
  addPinCategoryId: string | null;
  onSetAddPinCategoryId: (categoryId: string | null) => void;
  onAddManualDetection: (xNorm: number, yNorm: number, categoryId: string) => void;
  onDeleteDetection: (detectionId: string) => void;
  onReassignDetection: (detectionId: string, categoryId: string) => void;
  onPickFile: () => void;
  onDropFile: (file: File) => void;
  onOpenCamera: () => void;
  onSelectSample: (sample: SamplePhoto) => void;
  onClearPhoto: () => void;
}

export function InspectionCanvas({
  imageDataUrl,
  imageWidth,
  imageHeight,
  imageTitle,
  isAnalyzing,
  result,
  samples,
  overlayStyle,
  onOverlayStyleChange,
  hoveredCategoryId,
  hoveredDetectionId,
  selectedDetectionId,
  onHoverDetection,
  onSelectDetection,
  addPinCategoryId,
  onSetAddPinCategoryId,
  onAddManualDetection,
  onDeleteDetection,
  onReassignDetection,
  onPickFile,
  onDropFile,
  onOpenCamera,
  onSelectSample,
  onClearPhoto,
}: InspectionCanvasProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [brokenSamples, setBrokenSamples] = useState<Record<string, boolean>>({});

  const categoryMap = new Map<string, CategorySummary>();
  if (result) {
    for (const cat of result.categories) {
      categoryMap.set(cat.id, cat);
    }
  }

  function handleDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onDropFile(file);
    }
  }

  function handleStageClick(e: MouseEvent<HTMLDivElement>) {
    if (!addPinCategoryId || isAnalyzing) {
      if (selectedDetectionId) {
        onSelectDetection(null);
      }
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const xNorm = Math.round(((e.clientX - rect.left) / rect.width) * 1000);
    const yNorm = Math.round(((e.clientY - rect.top) / rect.height) * 1000);
    onAddManualDetection(
      Math.max(0, Math.min(1000, xNorm)),
      Math.max(0, Math.min(1000, yNorm)),
      addPinCategoryId
    );
  }

  const visibleDetections: DetectedObject[] = (result?.detections ?? []).filter((det) => {
    const cat = categoryMap.get(det.categoryId);
    return cat ? cat.visible : true;
  });

  const selectedDetection =
    visibleDetections.find((d) => d.id === selectedDetectionId) ?? null;

  if (!imageDataUrl) {
    return (
      <div className="flex flex-col gap-6">
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`bg-white border rounded-xl p-8 md:p-12 transition-colors flex flex-col items-center justify-center text-center min-h-[340px] ${
            isDragging
              ? 'border-blue-600 bg-blue-50/40'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 mb-4">
            <Upload className="w-5 h-5" />
          </div>

          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-900 mb-2 [text-wrap:balance]">
            Count and differentiate items from any photo
          </h1>
          <p className="text-sm md:text-base text-slate-600 max-w-lg mb-6 leading-relaxed">
            Drop an image, paste from clipboard, or snap a photo. Every object is detected,
            grouped by type or variant, and marked directly on the frame.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onPickFile}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
            >
              <ImagePlus className="w-4 h-4" />
              <span>Choose Photo</span>
            </button>

            <button
              type="button"
              onClick={onOpenCamera}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 focus-visible:outline-offset-2"
            >
              <Camera className="w-4 h-4" />
              <span>Use Camera</span>
            </button>
          </div>

          <p className="mt-5 text-xs text-slate-500">
            Supports JPG, PNG, and WebP · Press Ctrl+V anytime to paste an image
          </p>
        </div>

        <section id="sample-sets" aria-labelledby="sample-sets-heading" className="pt-2">
          <div className="flex items-baseline justify-between mb-3">
            <h2 id="sample-sets-heading" className="text-sm font-semibold text-slate-900">
              Try a sample photo
            </h2>
            <span className="text-xs text-slate-500">
              Click any set to run live counting and differentiation
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {samples.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => onSelectSample(sample)}
                className="group text-left bg-white border border-slate-200 hover:border-blue-500 rounded-xl overflow-hidden transition-colors focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <div className="aspect-[4/3] bg-slate-100 overflow-hidden relative">
                  {brokenSamples[sample.id] ? (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-slate-100 text-slate-500">
                      <ImagePlus className="w-6 h-6 mb-1.5" />
                      <span className="text-xs font-medium text-slate-700">{sample.title}</span>
                    </div>
                  ) : (
                    <img
                      src={sample.imageUrl}
                      alt={sample.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenSamples((prev) => ({ ...prev, [sample.id]: true }))
                      }
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                    />
                  )}
                </div>
                <div className="p-3.5 border-t border-slate-100">
                  <div className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                    {sample.title}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                    {sample.subtitle}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
      {/* Canvas Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-medium text-slate-900 truncate max-w-[180px]">
            {imageTitle}
          </span>
          <span className="text-xs text-slate-400" aria-hidden="true">
            ·
          </span>
          <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
            {imageWidth} × {imageHeight}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Overlay mode */}
          <div
            className="inline-flex items-center p-0.5 bg-slate-200/70 rounded-lg"
            role="group"
            aria-label="Marker overlay style"
          >
            {(
              [
                { id: 'boxes', label: 'Boxes' },
                { id: 'pins', label: 'Pins' },
                { id: 'clean', label: 'Clean' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onOverlayStyleChange(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  overlayStyle === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Inspect vs Add Pin Mode */}
          {result && result.categories.length > 0 && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  onSetAddPinCategoryId(
                    addPinCategoryId ? null : result.categories[0].id
                  )
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  addPinCategoryId
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                }`}
                title="Click on the photo to add a missed item"
              >
                {addPinCategoryId ? (
                  <Crosshair className="w-3.5 h-3.5" />
                ) : (
                  <MousePointer className="w-3.5 h-3.5" />
                )}
                <span>{addPinCategoryId ? 'Placing Pin' : 'Add Pin'}</span>
              </button>

              {addPinCategoryId && (
                <select
                  aria-label="Category for new pin"
                  value={addPinCategoryId}
                  onChange={(e) => onSetAddPinCategoryId(e.target.value)}
                  className="text-xs bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-slate-800 max-w-[140px]"
                >
                  {result.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code}. {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Zoom Controls */}
          <div className="inline-flex items-center border border-slate-200 bg-white rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
              className="px-2 py-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              aria-label="Zoom out"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="px-2 py-1 text-xs font-mono tabular-nums text-slate-700 border-x border-slate-200 hover:bg-slate-50 whitespace-nowrap"
              title="Reset zoom"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
              className="px-2 py-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              aria-label="Zoom in"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClearPhoto}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New Photo</span>
          </button>
        </div>
      </div>

      {/* Interactive Image Stage */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="relative bg-slate-100 overflow-auto p-4 md:p-6 flex items-center justify-center min-h-[420px] max-h-[72vh]"
      >
        <div
          onClick={handleStageClick}
          style={{
            width: `${zoom * 100}%`,
            maxWidth: zoom === 1 ? '100%' : 'none',
            aspectRatio: `${imageWidth} / ${imageHeight}`,
          }}
          className={`relative select-none rounded-lg overflow-hidden shadow-sm border border-slate-200 bg-slate-950 transition-[width] duration-150 ${
            addPinCategoryId ? 'cursor-crosshair' : 'cursor-default'
          }`}
        >
          <img
            src={imageDataUrl}
            alt={imageTitle}
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-full h-full object-contain block"
          />

          {/* Spatial Detections Overlay */}
          {overlayStyle !== 'clean' &&
            visibleDetections.map((det) => {
              const cat = categoryMap.get(det.categoryId);
              const color = cat?.color ?? '#2563EB';
              const code = cat?.code ?? 'A';
              const isHighlighted =
                hoveredDetectionId === det.id ||
                selectedDetectionId === det.id ||
                (hoveredCategoryId !== null && hoveredCategoryId === det.categoryId);
              const isDimmed =
                (hoveredCategoryId !== null && hoveredCategoryId !== det.categoryId) ||
                (hoveredDetectionId !== null && hoveredDetectionId !== det.id);

              const topPct = det.ymin / 10;
              const leftPct = det.xmin / 10;
              const heightPct = Math.max(2, (det.ymax - det.ymin) / 10);
              const widthPct = Math.max(2, (det.xmax - det.xmin) / 10);
              const centerXPct = (det.xmin + det.xmax) / 20;
              const centerYPct = (det.ymin + det.ymax) / 20;

              return (
                <div key={det.id}>
                  {overlayStyle === 'boxes' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectDetection(selectedDetectionId === det.id ? null : det.id);
                      }}
                      onMouseEnter={() => onHoverDetection(det.id)}
                      onMouseLeave={() => onHoverDetection(null)}
                      aria-label={`${det.label} (${code}${det.index})`}
                      style={{
                        top: `${topPct}%`,
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                        height: `${heightPct}%`,
                        borderColor: color,
                        backgroundColor: isHighlighted ? `${color}2E` : `${color}12`,
                        opacity: isDimmed ? 0.35 : 1,
                      }}
                      className={`absolute border-2 rounded transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-white ${
                        isHighlighted ? 'z-20 ring-2 ring-white/80' : 'z-10'
                      }`}
                    >
                      <span
                        style={{ backgroundColor: color }}
                        className="absolute -top-2.5 -left-0.5 px-1 py-0.2 text-[10px] font-mono font-semibold leading-tight text-white rounded-xs shadow-xs whitespace-nowrap"
                      >
                        {code}
                        {det.index}
                      </span>
                    </button>
                  )}

                  {overlayStyle === 'pins' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectDetection(selectedDetectionId === det.id ? null : det.id);
                      }}
                      onMouseEnter={() => onHoverDetection(det.id)}
                      onMouseLeave={() => onHoverDetection(null)}
                      aria-label={`${det.label} (${code}${det.index})`}
                      style={{
                        top: `${centerYPct}%`,
                        left: `${centerXPct}%`,
                        backgroundColor: color,
                        opacity: isDimmed ? 0.35 : 1,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 min-w-[24px] h-6 px-1.5 rounded-md border border-white text-[11px] font-mono font-bold text-white shadow-sm flex items-center justify-center transition-transform duration-150 ${
                        isHighlighted ? 'z-20 scale-125 ring-2 ring-slate-900/40' : 'z-10 hover:scale-110'
                      }`}
                    >
                      {code}
                      {det.index}
                    </button>
                  )}
                </div>
              );
            })}

          {/* Selected Marker Quick Edit Popover */}
          {selectedDetection && overlayStyle !== 'clean' && !addPinCategoryId && (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                top: `${Math.min(82, Math.max(8, (selectedDetection.ymin + selectedDetection.ymax) / 20))}%`,
                left: `${Math.min(72, Math.max(8, (selectedDetection.xmin + selectedDetection.xmax) / 20))}%`,
              }}
              className="absolute z-30 mt-3 w-60 bg-white border border-slate-200 rounded-lg shadow-lg p-3 text-left"
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    {selectedDetection.label}
                  </div>
                  {selectedDetection.note && (
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {selectedDetection.note}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteDetection(selectedDetection.id);
                    onSelectDetection(null);
                  }}
                  className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                  aria-label="Remove marker"
                  title="Remove this marker"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {result && result.categories.length > 1 && (
                <div className="pt-2 border-t border-slate-100">
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Assigned group
                  </label>
                  <select
                    value={selectedDetection.categoryId}
                    onChange={(e) =>
                      onReassignDetection(selectedDetection.id, e.target.value)
                    }
                    className="w-full text-xs bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 text-slate-800"
                  >
                    {result.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code}. {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Analysis Loading Scrim */}
          {isAnalyzing && (
            <div className="absolute inset-0 z-40 bg-slate-950/60 backdrop-blur-[2px] flex flex-col items-center justify-center text-white p-6">
              <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin mb-3" />
              <p className="text-sm font-medium">
                Scanning image and differentiating objects...
              </p>
              <p className="text-xs text-slate-300 mt-1">
                Locating coordinates and grouping variants
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Legend Strip when results exist */}
      {result && result.categories.length > 0 && (
        <div className="px-4 py-2.5 border-t border-slate-200 bg-white flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <span className="text-slate-500 font-medium">Legend:</span>
          {result.categories.map((cat) => {
            const count = result.detections.filter((d) => d.categoryId === cat.id).length || cat.estimatedTotal;
            return (
              <div
                key={cat.id}
                className={`inline-flex items-center gap-1.5 ${
                  cat.visible ? 'text-slate-800' : 'text-slate-400 line-through'
                }`}
              >
                <span
                  style={{ backgroundColor: cat.color }}
                  className="w-4 h-4 rounded-xs text-[10px] font-mono font-bold text-white inline-flex items-center justify-center shrink-0"
                >
                  {cat.code}
                </span>
                <span className="font-medium">{cat.name}</span>
                <span className="font-mono tabular-nums text-slate-500">({count})</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
