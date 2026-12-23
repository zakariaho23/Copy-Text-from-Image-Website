import { History, Keyboard, Moon, Sun, Upload } from 'lucide-react';
import type { ThemeMode } from '../types/ocr';

interface TopBarProps {
  historyCount: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenHistory: () => void;
  onOpenShortcuts: () => void;
  onTriggerUpload: () => void;
}

export function TopBar({
  historyCount,
  theme,
  onToggleTheme,
  onOpenHistory,
  onOpenShortcuts,
  onTriggerUpload,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs transition-colors duration-150 dark:border-slate-800 dark:bg-[#0F172A]/95">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
        <a
          href="/"
          className="font-display text-[17px] font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-100"
        >
          Copy Text from Image
        </a>

        <nav
          aria-label="Workspace utilities"
          className="flex items-center gap-4 sm:gap-6"
        >
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors duration-150 hover:text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:text-white"
          >
            <History className="h-4 w-4 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <span>History</span>
            {historyCount > 0 && (
              <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                ({historyCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenShortcuts}
            className="hidden sm:inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors duration-150 hover:text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:text-white"
          >
            <Keyboard className="h-4 w-4 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <span>Shortcuts</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onTriggerUpload}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-800 transition-colors duration-150 hover:border-slate-400 hover:bg-slate-50 active:scale-[0.99] whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-800"
          >
            <Upload className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            <span className="hidden sm:inline">Upload Images</span>
            <span className="sm:hidden">Upload</span>
          </button>
        </div>
      </div>
    </header>
  );
}
