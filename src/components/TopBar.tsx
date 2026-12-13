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
    <header className="sticky top-0 z-20 border-t-3 border-t-brand border-b border-slate-200 bg-white/95 backdrop-blur-xs shadow-2xs">
      <div className="mx-auto flex h-16 max-w-340 items-center justify-between gap-3 px-4 sm:gap-6 sm:px-6 lg:px-8">
        <a
          href="/"
          aria-label="CopyText from Image home"
          className="flex items-center gap-2.5 shrink-0 focus-visible:rounded-md"
        >
          <img
            src="/logo-full.png"
            alt="CopyText from Image"
            className="h-8 w-auto object-contain mix-blend-multiply sm:h-9"
          />
        </a>

        <nav
          aria-label="Workspace utilities"
          className="flex items-center gap-2 sm:gap-5"
        >
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-navy-muted transition-colors duration-150 hover:bg-slate-100 hover:text-navy whitespace-nowrap shrink-0"
          >
            <History className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span>History</span>
            {historyCount > 0 && (
              <span className="rounded-full bg-orange-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand tabular-nums">
                {historyCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenShortcuts}
            className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-navy-muted transition-colors duration-150 hover:bg-slate-100 hover:text-navy whitespace-nowrap shrink-0"
          >
            <Keyboard className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span>Shortcuts</span>
          </button>

          <button
            type="button"
            onClick={onTriggerUpload}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-navy px-3 text-sm font-medium text-white shadow-xs transition-colors duration-150 hover:bg-navy-muted active:scale-[0.99] whitespace-nowrap shrink-0 sm:gap-2 sm:px-4"
          >
            <Upload className="h-4 w-4 text-brand-bright" aria-hidden="true" />
            <span className="sm:hidden">Upload</span>
            <span className="hidden sm:inline">Upload Image</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
