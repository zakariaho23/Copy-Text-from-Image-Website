import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertCircle, Link2, Loader2, X } from 'lucide-react';

interface UrlImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (file: File) => void;
}

export function UrlImportModal({ isOpen, onClose, onImport }: UrlImportModalProps) {
  const [urlValue, setUrlValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    const id = window.setTimeout(() => inputRef.current?.focus(), 40);
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, loading, onClose]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = urlValue.trim();
    if (!trimmed) {
      setError('Paste a direct image link starting with https:// or http://.');
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      setError('That does not look like a valid URL. Check the link and try again.');
      return;
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      setError('Only http:// and https:// image links are supported.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/fetch-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: parsed.toString() }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? 'Could not load an image from that link.');
      }

      const blob = await response.blob();
      const rawName = response.headers.get('x-image-filename');
      const fileName = rawName
        ? decodeURIComponent(rawName)
        : `imported-image-${Date.now()}.png`;

      const file = new File([blob], fileName, {
        type: blob.type || 'image/png',
      });

      setUrlValue('');
      onImport(file);
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not load that image URL. Try downloading it and uploading instead.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Load image from URL"
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-deep/65 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-navy-muted dark:bg-navy-surface">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-navy-muted">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-brand dark:text-brand-bright" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-navy dark:text-slate-100">
              Load Image from URL
            </h2>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            aria-label="Close URL loader"
            className="rounded-md p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-navy disabled:opacity-45 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5">
          <label
            htmlFor="image-url-input"
            className="block text-xs font-medium text-slate-600 dark:text-slate-300"
          >
            Direct image link (PNG, JPG, WebP, GIF, or BMP)
          </label>
          <input
            ref={inputRef}
            id="image-url-input"
            type="url"
            inputMode="url"
            placeholder="https://example.com/receipt.png"
            value={urlValue}
            disabled={loading}
            onChange={(e) => {
              setUrlValue(e.target.value);
              if (error) setError(null);
            }}
            className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-navy placeholder:text-slate-400 focus:border-brand focus:outline-none disabled:opacity-60 dark:border-navy-muted dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
          />

          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            The image is fetched once to load it into your browser. OCR itself runs locally.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/80 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="leading-snug">{error}</span>
            </div>
          )}

          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={onClose}
              className="h-9 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-45 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !urlValue.trim()}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-45"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Loading…</span>
                </>
              ) : (
                <span>Load Image</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
