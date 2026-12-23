import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { BatchItem } from '../types/ocr';

interface BatchQueueBarProps {
  items: BatchItem[];
  activeId: string | null;
  isBatchRunning: boolean;
  isAnyRunning: boolean;
  onSelectItem: (id: string) => void;
  onRemoveItem: (id: string) => void;
  onAddMore: () => void;
  onExtractAll: () => void;
  onCancelBatch: () => void;
  onClearAll: () => void;
}

export function BatchQueueBar({
  items,
  activeId,
  isBatchRunning,
  isAnyRunning,
  onSelectItem,
  onRemoveItem,
  onAddMore,
  onExtractAll,
  onCancelBatch,
  onClearAll,
}: BatchQueueBarProps) {
  if (items.length === 0) return null;

  const completedCount = items.filter((item) => item.status === 'success').length;
  const pendingCount = items.filter(
    (item) => item.status === 'idle' || item.status === 'error' || item.status === 'queued',
  ).length;

  return (
    <section
      aria-label="Image batch queue"
      className="mb-4 rounded-xl border border-slate-200 bg-white dark:border-navy-muted dark:bg-navy-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2 dark:border-navy-muted">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-navy dark:text-slate-100">
            Queue
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {completedCount}/{items.length} processed
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onAddMore}
            disabled={isAnyRunning}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-45 dark:border-navy-muted dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Images</span>
          </button>

          {items.length > 1 && (
            isBatchRunning ? (
              <button
                type="button"
                onClick={onCancelBatch}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300 whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Stop Batch</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onExtractAll}
                disabled={isAnyRunning || pendingCount === 0}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-brand px-2.5 text-xs font-medium text-white transition-colors hover:bg-brand-hover disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 whitespace-nowrap"
              >
                <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                <span>
                  Extract All{pendingCount > 0 && pendingCount < items.length ? ` (${pendingCount})` : ''}
                </span>
              </button>
            )
          )}

          {items.length > 1 && (
            <button
              type="button"
              onClick={onClearAll}
              disabled={isAnyRunning}
              aria-label="Clear batch queue"
              title="Clear queue"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:text-slate-500 dark:hover:bg-red-950/50 dark:hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto px-3.5 py-2.5">
        {items.map((item) => {
          const isActive = item.id === activeId;
          return (
            <div
              key={item.id}
              className={`group relative flex w-44 shrink-0 items-center gap-2.5 rounded-lg border p-1.5 transition-colors duration-150 ${
                isActive
                  ? 'border-brand bg-brand-soft/80 dark:border-brand dark:bg-orange-950/30'
                  : 'border-slate-200 bg-[#F6F7FA] hover:border-slate-300 dark:border-navy-muted dark:bg-slate-800/40 dark:hover:border-slate-700'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectItem(item.id)}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <div className="h-10 w-10 shrink-0 overflow-hidden rounded border border-slate-200 bg-white dark:border-navy-muted dark:bg-navy-surface">
                  <img
                    src={item.image.objectUrl}
                    alt={item.image.name}
                    className="h-full w-full object-cover"
                    style={{
                      transform: item.rotation ? `rotate(${item.rotation}deg)` : undefined,
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-xs font-medium text-slate-800 dark:text-slate-100"
                    title={item.image.name}
                  >
                    {item.image.name}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {item.status === 'running' && (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin text-brand dark:text-brand-bright" aria-hidden="true" />
                        <span>{item.progress.percent}%</span>
                      </>
                    )}
                    {item.status === 'queued' && <span>Queued</span>}
                    {item.status === 'idle' && <span>Ready</span>}
                    {item.status === 'success' && (
                      <>
                        <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {item.confidence ?? 0}%
                        </span>
                      </>
                    )}
                    {item.status === 'error' && (
                      <>
                        <AlertCircle className="h-3 w-3 text-red-600 dark:text-red-400" aria-hidden="true" />
                        <span className="text-red-600 dark:text-red-400">Error</span>
                      </>
                    )}
                  </p>
                </div>
              </button>

              {!isAnyRunning && (
                <button
                  type="button"
                  onClick={() => onRemoveItem(item.id)}
                  aria-label={`Remove ${item.image.name} from queue`}
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 opacity-0 transition-opacity hover:bg-slate-200 hover:text-slate-700 group-hover:opacity-100 focus:opacity-100 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
