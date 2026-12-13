import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Eraser,
  FileText,
  Loader2,
  ScanText,
  Undo2,
  WrapText,
  X,
} from 'lucide-react';
import { LANGUAGES, getLanguageOption } from '../config/ocr';
import type { ExtractionProgress, TextMetrics } from '../types/ocr';
import { formatDuration } from '../services/textUtils';

interface OutputWorkbenchProps {
  language: string;
  text: string;
  metrics: TextMetrics;
  hasImage: boolean;
  progress: ExtractionProgress;
  confidence: number | null;
  durationMs: number | null;
  errorMessage: string | null;
  copyState: 'idle' | 'copied' | 'error';
  copyError: string | null;
  canUndoClean: boolean;
  onLanguageChange: (code: string) => void;
  onTextChange: (nextText: string) => void;
  onExtract: () => void;
  onCancel: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onCleanLineBreaks: () => void;
  onUndoClean: () => void;
  onClearText: () => void;
  onDismissError: () => void;
}

export function OutputWorkbench({
  language,
  text,
  metrics,
  hasImage,
  progress,
  confidence,
  durationMs,
  errorMessage,
  copyState,
  copyError,
  canUndoClean,
  onLanguageChange,
  onTextChange,
  onExtract,
  onCancel,
  onCopy,
  onDownload,
  onCleanLineBreaks,
  onUndoClean,
  onClearText,
  onDismissError,
}: OutputWorkbenchProps) {
  const isRunning =
    progress.status === 'preparing' ||
    progress.status === 'loading' ||
    progress.status === 'recognizing';

  const currentLang = getLanguageOption(language);
  const primaryLanguages = LANGUAGES.filter((item) => item.group === 'primary');
  const additionalLanguages = LANGUAGES.filter((item) => item.group === 'additional');

  const hasText = text.length > 0;
  const isEmptySuccess =
    progress.status === 'success' && text.trim().length === 0 && !errorMessage;
  const isLowConfidence =
    confidence !== null && confidence > 0 && confidence < 65 && hasText;

  return (
    <section
      aria-label="Extracted text"
      className="flex min-h-85 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs sm:min-h-105 lg:min-h-150"
    >
      {/* Top Action & Language Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-slate-50/70 px-3 py-2.5 sm:gap-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <label
            htmlFor="ocr-language-select"
            className="text-sm font-semibold text-navy whitespace-nowrap shrink-0"
          >
            Language
          </label>
          <select
            id="ocr-language-select"
            value={language}
            onChange={(event) => onLanguageChange(event.target.value)}
            disabled={isRunning}
            className="h-9 max-w-41.25 truncate rounded-lg border border-slate-300 bg-white px-2.5 pr-7 text-sm font-medium text-navy transition-colors duration-150 hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-50 sm:max-w-none sm:px-3 sm:pr-8"
          >
            <optgroup label="Featured Languages">
              {primaryLanguages.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label} ({item.nativeName})
                </option>
              ))}
            </optgroup>
            <optgroup label="More Languages">
              {additionalLanguages.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label} ({item.nativeName})
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isRunning ? (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 text-sm font-medium text-red-700 transition-colors duration-150 hover:bg-red-100 active:scale-[0.99] whitespace-nowrap shrink-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onExtract}
              disabled={!hasImage}
              className={`inline-flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors duration-150 active:scale-[0.99] whitespace-nowrap shrink-0 ${
                hasImage
                  ? 'bg-brand text-white shadow-xs hover:bg-brand-bright'
                  : 'cursor-not-allowed bg-slate-200 text-slate-500'
              }`}
            >
              <ScanText className="h-4 w-4" aria-hidden="true" />
              <span>Extract Text</span>
            </button>
          )}
        </div>
      </div>

      {/* Determinate Progress Bar */}
      {isRunning && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-orange-200/70 bg-orange-50/50 px-4 py-3"
        >
          <div className="mb-2 flex items-center justify-between gap-4 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-navy">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" aria-hidden="true" />
              <span>{progress.stageLabel}…</span>
            </span>
            <span className="font-mono font-medium text-brand tabular-nums">
              {progress.percent}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-orange-100">
            <div
              className="h-full origin-left rounded-full bg-brand-bright transition-transform duration-200 ease-out"
              style={{ transform: `scaleX(${Math.max(0.04, progress.percent / 100)})` }}
            />
          </div>
        </div>
      )}

      {/* Error State Banner */}
      {(errorMessage || copyError) && (
        <div
          role="alert"
          className="mx-4 mt-4 flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50/80 px-3.5 py-3 text-sm text-red-800"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <p className="leading-snug">{errorMessage ?? copyError}</p>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error message"
            className="rounded p-1 text-red-600 transition-colors hover:bg-red-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* No Text Detected Notice */}
      {isEmptySuccess && (
        <div
          role="status"
          className="mx-4 mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-3 text-sm text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <p className="leading-snug">
            No readable text was detected. Try rotating the image, enabling{' '}
            <span className="font-medium">Enhance Contrast</span>, or checking the selected
            language.
          </p>
        </div>
      )}

      {/* Low Confidence Advisory */}
      {isLowConfidence && !errorMessage && (
        <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              Low OCR confidence (<span className="font-mono tabular-nums">{confidence}%</span>) —
              review text carefully or retry with Enhance Contrast.
            </span>
          </div>
        </div>
      )}

      {/* Main Editable Textarea / Empty State */}
      <div className="relative flex flex-1 flex-col">
        {!hasText && !isRunning ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
            <FileText className="mb-3 h-7 w-7 text-slate-300" aria-hidden="true" />
            <p className="font-display text-sm font-medium text-slate-700">
              {hasImage ? 'Ready to extract text' : 'Extracted text will appear here'}
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
              {hasImage
                ? 'Click Extract Text above or press Ctrl+Enter to recognize text in the selected language.'
                : 'Load an image on the left to inspect it and extract editable text privately in your browser.'}
            </p>
          </div>
        ) : null}

        <textarea
          aria-label="Extracted text editor"
          dir={currentLang.dir}
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          disabled={isRunning}
          spellCheck={currentLang.code === 'eng'}
          placeholder=""
          className={`flex-1 resize-none bg-transparent p-4 sm:p-5 text-[15px] leading-relaxed text-slate-900 focus:outline-none disabled:opacity-50 ${
            currentLang.dir === 'rtl' ? 'text-right' : 'text-left'
          }`}
        />
      </div>

      {/* Bottom Metrics & Output Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-2.5">
        {/* Clean Unboxed Tabular Metadata */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
          <span>
            {metrics.words} {metrics.words === 1 ? 'word' : 'words'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {metrics.characters} {metrics.characters === 1 ? 'char' : 'chars'}
          </span>
          {confidence !== null && hasText && (
            <>
              <span aria-hidden="true">·</span>
              <span
                className={
                  confidence >= 80
                    ? 'text-emerald-700'
                    : confidence >= 65
                      ? 'text-slate-600'
                      : 'text-amber-700'
                }
              >
                {confidence}% confidence
              </span>
            </>
          )}
          {durationMs !== null && hasText && (
            <>
              <span aria-hidden="true">·</span>
              <span>{formatDuration(durationMs)}</span>
            </>
          )}
        </div>

        {/* Action Cluster */}
        <div className="flex flex-wrap items-center gap-1.5">
          {canUndoClean ? (
            <button
              type="button"
              onClick={onUndoClean}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Undo2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Undo Clean</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onCleanLineBreaks}
              disabled={!hasText || isRunning}
              title="Merge broken line wraps inside paragraphs while preserving blank-line breaks"
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <WrapText className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Clean Breaks</span>
            </button>
          )}

          <button
            type="button"
            onClick={onDownload}
            disabled={!hasText || isRunning}
            title="Download extracted text as a .txt file"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>Download</span>
          </button>

          <button
            type="button"
            onClick={onClearText}
            disabled={!hasText || isRunning}
            aria-label="Clear extracted text"
            title="Clear text"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 transition-colors duration-150 hover:border-rose-300 hover:bg-rose-100 hover:text-rose-800 disabled:pointer-events-none disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear</span>
          </button>

          <button
            type="button"
            onClick={onCopy}
            disabled={!hasText || isRunning}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors duration-150 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40 whitespace-nowrap shrink-0 ${
              copyState === 'copied'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-navy bg-navy text-white hover:bg-navy-muted'
            }`}
          >
            {copyState === 'copied' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-brand-bright" aria-hidden="true" />
                <span>Copy Text</span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
