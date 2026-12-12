import { useEffect, useState } from 'react';
import { Check, Clock, Copy, Trash2, X } from 'lucide-react';
import { getLanguageOption } from '../config/ocr';
import type { HistoryEntry } from '../types/ocr';
import { formatTimestamp } from '../services/textUtils';
import { copyToClipboard } from '../services/clipboard';

interface HistoryDrawerProps {
  isOpen: boolean;
  entries: HistoryEntry[];
  onClose: () => void;
  onRestore: (entry: HistoryEntry) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export function HistoryDrawer({
  isOpen,
  entries,
  onClose,
  onRestore,
  onDelete,
  onClearAll,
}: HistoryDrawerProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyEntry = async (entry: HistoryEntry) => {
    const result = await copyToClipboard(entry.text);
    if (result.ok) {
      setCopiedId(entry.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === entry.id ? null : current));
      }, 1800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/25 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Recent extraction history"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent Extractions
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {entries.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700"
              >
                Clear All
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close history"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
          {entries.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-8 text-center">
              <Clock className="mb-3 h-7 w-7 text-slate-300" aria-hidden="true" />
              <p className="font-display text-sm font-medium text-slate-800">
                No extraction history yet
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Completed extractions are stored locally in this browser so you can revisit or
                re-copy them anytime.
              </p>
            </div>
          ) : (
            entries.map((entry) => {
              const lang = getLanguageOption(entry.language);
              const isCopied = copiedId === entry.id;

              return (
                <div
                  key={entry.id}
                  className="group px-5 py-4 transition-colors duration-150 hover:bg-[#F8F9FB]"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <p
                      className="truncate text-sm font-medium text-slate-900"
                      title={entry.fileName}
                    >
                      {entry.fileName}
                    </p>
                    <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                      {formatTimestamp(entry.createdAt)}
                    </span>
                  </div>

                  <div className="mb-2.5 flex items-center gap-2 text-xs text-slate-500">
                    <span>{lang.label}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{entry.wordCount} words</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{entry.confidence}% conf.</span>
                  </div>

                  <p
                    dir={lang.dir}
                    className={`mb-3 line-clamp-2 text-xs leading-relaxed text-slate-600 ${
                      lang.dir === 'rtl' ? 'text-right' : 'text-left'
                    }`}
                  >
                    {entry.text}
                  </p>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onRestore(entry);
                        onClose();
                      }}
                      className="text-xs font-medium text-blue-600 transition-colors hover:text-blue-700"
                    >
                      Open in Editor
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleCopyEntry(entry)}
                        className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                            <span className="text-emerald-700">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(entry.id)}
                        aria-label={`Delete ${entry.fileName} from history`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
