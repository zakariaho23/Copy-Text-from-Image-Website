import { ExternalLink, ShieldCheck } from 'lucide-react';

interface FooterProps {
  onOpenHistory: () => void;
  onOpenShortcuts: () => void;
}

export function Footer({ onOpenHistory, onOpenShortcuts }: FooterProps) {
  return (
    <footer className="mt-10 border-t border-navy-muted bg-navy text-slate-300">
      <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          {/* Brand */}
          <div className="flex items-center gap-3.5">
            <img
              src="/logo-icon.png"
              alt="CopyText from Image icon"
              className="h-11 w-11 rounded-xl border border-navy-muted object-cover shrink-0"
            />
            <div>
              <p className="font-display text-base font-bold tracking-tight">
                <span className="text-brand-bright">Copy</span>
                <span className="text-white">Text</span>{' '}
                <span className="text-xs font-medium tracking-wider text-slate-300/80 uppercase">
                  from Image
                </span>
              </p>
              <p className="mt-0.5 text-xs text-slate-300/75">
                Fast, private optical character recognition right in your browser.
              </p>
            </div>
          </div>

          {/* Quick Links */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-300">
            <button
              type="button"
              onClick={onOpenHistory}
              className="transition-colors hover:text-brand-bright"
            >
              History
            </button>
            <button
              type="button"
              onClick={onOpenShortcuts}
              className="transition-colors hover:text-brand-bright"
            >
              Shortcuts
            </button>
            <a
              href="https://copytextfromimage.vercel.app/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-brand-bright"
            >
              <span>Official Website</span>
              <ExternalLink className="h-3 w-3 opacity-75" aria-hidden="true" />
            </a>
            <a
              href="https://github.com/zakariaho23/Copy-Text-from-Image-Website"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-brand-bright"
            >
              <span>GitHub</span>
              <ExternalLink className="h-3 w-3 opacity-75" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="mt-6 flex flex-col gap-3 border-t border-navy-muted pt-5 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; 2026 <span className="font-medium text-white">Zakaria Haj Othman</span>. All
            rights reserved.
          </p>
          <p className="inline-flex items-center gap-1.5 text-slate-300/80">
            <ShieldCheck className="h-3.5 w-3.5 text-brand-bright shrink-0" aria-hidden="true" />
            <span>100% Local Processing · Images Never Leave Your Device</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
