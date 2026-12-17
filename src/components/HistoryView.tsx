import { ArrowUpRight, Trash2 } from 'lucide-react';
import type { HistoryEntry } from '../types';

interface HistoryViewProps {
  entries: HistoryEntry[];
  onLoadEntry: (entry: HistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onBackToWorkspace: () => void;
}

export function HistoryView({
  entries,
  onLoadEntry,
  onDeleteEntry,
  onClearAll,
  onBackToWorkspace,
}: HistoryViewProps) {
  return (
    <section aria-labelledby="history-heading" className="max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 id="history-heading" className="text-xl font-semibold text-slate-900">
            Recent Counts
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Saved locally in this browser for quick reference.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {entries.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="px-3.5 py-2 text-xs font-medium text-rose-700 bg-white border border-slate-200 hover:border-rose-300 hover:bg-rose-50 rounded-lg transition-colors whitespace-nowrap"
            >
              Clear History
            </button>
          )}
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
          >
            Back to Workspace
          </button>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-sm font-medium text-slate-800 mb-1">No saved counts yet</p>
          <p className="text-xs text-slate-500 mb-5">
            Analyze a photo or run one of the sample sets to save your results here.
          </p>
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
          >
            Open Workspace
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                <img
                  src={entry.thumbnailUrl}
                  alt={entry.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3 border-t border-slate-100">
                <div>
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {entry.title}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                    <span className="font-mono tabular-nums font-medium text-slate-800">
                      {entry.totalCount} items
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.categoryCount} groups</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {new Date(entry.createdAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onLoadEntry(entry)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors"
                  >
                    <span>Open Breakdown</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(entry.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                    aria-label={`Delete ${entry.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
