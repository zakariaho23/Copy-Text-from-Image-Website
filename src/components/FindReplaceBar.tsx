import { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Replace, X } from 'lucide-react';

interface FindReplaceBarProps {
  query: string;
  replacement: string;
  caseSensitive: boolean;
  matchCount: number;
  activeMatchIndex: number;
  onQueryChange: (value: string) => void;
  onReplacementChange: (value: string) => void;
  onToggleCaseSensitive: () => void;
  onPrevMatch: () => void;
  onNextMatch: () => void;
  onReplaceCurrent: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
}

export function FindReplaceBar({
  query,
  replacement,
  caseSensitive,
  matchCount,
  activeMatchIndex,
  onQueryChange,
  onReplacementChange,
  onToggleCaseSensitive,
  onPrevMatch,
  onNextMatch,
  onReplaceCurrent,
  onReplaceAll,
  onClose,
}: FindReplaceBarProps) {
  const findInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    findInputRef.current?.focus();
    findInputRef.current?.select();
  }, []);

  return (
    <div
      role="region"
      aria-label="Find and replace"
      className="border-b border-slate-200 bg-[#F8F9FB] px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/80"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-[160px] flex-1 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 focus-within:border-blue-500 dark:border-slate-700 dark:bg-slate-800">
          <input
            ref={findInputRef}
            type="text"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                if (event.shiftKey) onPrevMatch();
                else onNextMatch();
              } else if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
              }
            }}
            placeholder="Find…"
            aria-label="Find text"
            className="h-7 w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <button
            type="button"
            aria-pressed={caseSensitive}
            onClick={onToggleCaseSensitive}
            title="Match case"
            className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-medium transition-colors ${
              caseSensitive
                ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300'
                : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700'
            }`}
          >
            Aa
          </button>
        </div>

        <div className="flex items-center gap-1 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
          <span className="min-w-[52px] text-right">
            {query ? (matchCount > 0 ? `${activeMatchIndex + 1}/${matchCount}` : '0 found') : '—'}
          </span>
          <button
            type="button"
            onClick={onPrevMatch}
            disabled={matchCount === 0}
            aria-label="Previous match"
            className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onNextMatch}
            disabled={matchCount === 0}
            aria-label="Next match"
            className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close find and replace"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <div className="flex min-w-[160px] flex-1 items-center rounded-md border border-slate-300 bg-white px-2.5 focus-within:border-blue-500 dark:border-slate-700 dark:bg-slate-800">
          <input
            type="text"
            value={replacement}
            onChange={(event) => onReplacementChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                onReplaceCurrent();
              } else if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
              }
            }}
            placeholder="Replace with…"
            aria-label="Replace with text"
            className="h-7 w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onReplaceCurrent}
            disabled={matchCount === 0}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Replace className="h-3 w-3" aria-hidden="true" />
            <span>Replace</span>
          </button>
          <button
            type="button"
            onClick={onReplaceAll}
            disabled={matchCount === 0}
            className="inline-flex h-7 items-center rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            Replace All
          </button>
        </div>
      </div>
    </div>
  );
}
