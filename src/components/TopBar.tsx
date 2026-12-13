import { History, Keyboard, Upload } from 'lucide-react';

interface TopBarProps {
  historyCount: number;
  onOpenHistory: () => void;
  onOpenShortcuts: () => void;
  onTriggerUpload: () => void;
}

export function TopBar({
  historyCount,
  onOpenHistory,
  onOpenShortcuts,
  onTriggerUpload,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex h-14 max-w-[1360px] items-center justify-between gap-3 px-4 sm:gap-8 sm:px-6 lg:px-8">
        <a
          href="/"
          className="font-display text-[15px] font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0 sm:text-[17px]"
        >
          Copy Text from Image
        </a>

        <nav
          aria-label="Workspace utilities"
          className="flex items-center gap-3 sm:gap-6"
        >
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors duration-150 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <History className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>History</span>
            {historyCount > 0 && (
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                ({historyCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenShortcuts}
            className="hidden sm:inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors duration-150 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <Keyboard className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Shortcuts</span>
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onTriggerUpload}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-medium text-slate-800 transition-colors duration-150 hover:border-slate-400 hover:bg-slate-50 active:scale-[0.99] whitespace-nowrap shrink-0 sm:gap-2 sm:px-3.5"
          >
            <Upload className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <span className="sm:hidden">Upload</span>
            <span className="hidden sm:inline">Upload Image</span>
          </button>
        </div>
      </div>
    </header>
  );
}
