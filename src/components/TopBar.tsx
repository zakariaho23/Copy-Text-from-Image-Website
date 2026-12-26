import { History, Keyboard, Moon, Sun, Upload } from 'lucide-react';
import type { ThemeMode } from '../types/ocr';
import { PWAInstallButton } from './PWAInstallButton';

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
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-xs transition-colors duration-150 dark:border-navy-muted dark:bg-navy/95">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
        <a
          href="/"
          aria-label="CopyText from Image home"
          className="flex items-center whitespace-nowrap shrink-0"
        >
          {/* Light mode: full wordmark logo on seamless white header */}
          <img
            src="/logo-full.png"
            alt="CopyText from Image"
            className="h-9 w-auto object-contain dark:hidden sm:h-10"
          />
          {/* Dark mode: icon mark + crisp high-contrast wordmark */}
          <span className="hidden items-center gap-2.5 dark:inline-flex">
            <img
              src="/logo-icon.png"
              alt="CopyText from Image"
              className="h-9 w-9 rounded-lg object-cover shrink-0"
            />
            <span className="font-display text-lg font-bold tracking-tight">
              <span className="text-brand-bright">Copy</span>
              <span className="text-white">Text</span>
            </span>
          </span>
        </a>

        <nav
          aria-label="Workspace utilities"
          className="flex items-center gap-4 sm:gap-6"
        >
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-navy/80 transition-colors duration-150 hover:text-brand whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:text-brand-bright"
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
            className="hidden sm:inline-flex items-center gap-1.5 text-sm font-medium text-navy/80 transition-colors duration-150 hover:text-brand whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:text-brand-bright"
          >
            <Keyboard className="h-4 w-4 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <span>Shortcuts</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-navy/75 transition-colors duration-150 hover:bg-brand-soft hover:text-brand dark:text-slate-300 dark:hover:bg-navy-muted dark:hover:text-brand-bright"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onTriggerUpload}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-navy/20 bg-white px-3.5 text-sm font-medium text-navy transition-colors duration-150 hover:border-brand hover:bg-brand-soft hover:text-brand active:scale-[0.99] whitespace-nowrap shrink-0 dark:border-navy-muted dark:bg-navy-surface dark:text-slate-100 dark:hover:border-brand-bright dark:hover:bg-navy-muted"
          >
            <Upload className="h-4 w-4 text-brand dark:text-brand-bright" aria-hidden="true" />
            <span className="hidden sm:inline">Upload Images</span>
            <span className="sm:hidden">Upload</span>
          </button>
        </div>
      </div>
    </header>
  );
}
