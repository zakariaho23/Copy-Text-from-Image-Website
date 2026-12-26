import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Install CopyText for offline use"
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-brand-border bg-brand-soft px-2.5 text-xs font-medium text-brand transition-colors duration-150 hover:bg-brand hover:text-white whitespace-nowrap shrink-0 dark:border-brand/50 dark:bg-orange-950/50 dark:text-orange-300 dark:hover:bg-brand dark:hover:text-white"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden md:inline">Install App</span>
        <span className="md:hidden">Install</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Install CopyText on your Home Screen"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-brand-border bg-brand-soft px-2.5 text-xs font-medium text-brand transition-colors duration-150 hover:bg-brand hover:text-white whitespace-nowrap shrink-0 dark:border-brand/50 dark:bg-orange-950/50 dark:text-orange-300 dark:hover:bg-brand dark:hover:text-white"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install CopyText on iPhone or iPad"
            className="fixed inset-0 z-50 flex items-center justify-center bg-navy-deep/65 p-4 backdrop-blur-xs"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
          >
            <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-navy-muted dark:bg-navy-surface">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display text-base font-semibold text-navy dark:text-slate-100">
                  Install on iPhone or iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <span className="font-mono text-xs font-semibold text-brand mt-0.5">1.</span>
                  <span>
                    Tap the{' '}
                    <span className="inline-flex items-center gap-1 font-medium text-navy dark:text-slate-100">
                      Share <Share className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>{' '}
                    button in Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono text-xs font-semibold text-brand mt-0.5">2.</span>
                  <span>
                    Scroll down and tap{' '}
                    <strong className="text-navy dark:text-slate-100">Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 h-9 w-full rounded-lg bg-brand text-sm font-medium text-white hover:bg-brand-hover"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
