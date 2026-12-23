import { useEffect } from 'react';
import { X } from 'lucide-react';

interface ShortcutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'Ctrl / ⌘ + V', description: 'Paste screenshot or image from clipboard' },
  { keys: 'Ctrl / ⌘ + O', description: 'Open file picker (supports multiple images)' },
  { keys: 'Ctrl / ⌘ + Enter', description: 'Extract text from active image' },
  { keys: 'Ctrl / ⌘ + F', description: 'Toggle Find & Replace inside editor' },
  { keys: 'Ctrl / ⌘ + Shift + C', description: 'Copy extracted text to clipboard' },
  { keys: 'Esc', description: 'Cancel active run, exit crop, or close panels' },
] as const;

export function ShortcutModal({ isOpen, onClose }: ShortcutModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/30 px-4 backdrop-blur-[1px] dark:bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex h-13 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Keyboard Shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul className="divide-y divide-slate-100 px-5 py-2 dark:divide-slate-800">
          {SHORTCUTS.map((item) => (
            <li
              key={item.keys}
              className="flex items-center justify-between gap-4 py-3 text-sm"
            >
              <span className="text-slate-600 dark:text-slate-300">{item.description}</span>
              <kbd className="rounded border border-slate-200 bg-[#F8F9FB] px-2 py-0.5 font-mono text-xs font-medium text-slate-800 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {item.keys}
              </kbd>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
