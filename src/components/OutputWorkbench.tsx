import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eraser,
  Eye,
  FileText,
  Loader2,
  ScanText,
  Search,
  Undo2,
  WrapText,
  X,
} from 'lucide-react';
import {
  LOW_CONFIDENCE_THRESHOLD,
  OCR_LAYOUT_MODES,
  getComboDirection,
} from '../config/ocr';
import type {
  ExportFormat,
  ExtractionProgress,
  OcrLayoutMode,
  TextMetrics,
} from '../types/ocr';
import {
  detectTextDirection,
  findAllMatches,
  formatDuration,
  replaceAllMatches,
} from '../services/textUtils';
import { LanguageMultiSelect } from './LanguageMultiSelect';
import { FindReplaceBar } from './FindReplaceBar';

interface OutputWorkbenchProps {
  selectedLanguages: string[];
  layoutMode: OcrLayoutMode;
  autoInverted: boolean;
  text: string;
  metrics: TextMetrics;
  hasImage: boolean;
  progress: ExtractionProgress;
  confidence: number | null;
  durationMs: number | null;
  lowConfidenceWordCount: number;
  showOverlay: boolean;
  errorMessage: string | null;
  copyState: 'idle' | 'copied' | 'error';
  copyError: string | null;
  undoLabel: string | null;
  completedBatchCount: number;
  findOpen: boolean;
  jumpRequest: { start: number; end: number; nonce: number } | null;
  onToggleFind: (nextOpen: boolean) => void;
  onLanguagesChange: (codes: string[]) => void;
  onLayoutModeChange: (mode: OcrLayoutMode) => void;
  onTextChange: (nextText: string) => void;
  onApplyBulkEdit: (nextText: string, label: string) => void;
  onUndo: () => void;
  onExtract: () => void;
  onCancel: () => void;
  onCopy: () => void;
  onExportCurrent: (format: ExportFormat) => void;
  onExportBatch: (format: ExportFormat) => void;
  onCleanLineBreaks: () => void;
  onClearText: () => void;
  onShowOverlays: () => void;
  onDismissError: () => void;
}

export function OutputWorkbench({
  selectedLanguages,
  layoutMode,
  autoInverted,
  text,
  metrics,
  hasImage,
  progress,
  confidence,
  durationMs,
  lowConfidenceWordCount,
  showOverlay,
  errorMessage,
  copyState,
  copyError,
  undoLabel,
  completedBatchCount,
  findOpen,
  jumpRequest,
  onToggleFind,
  onLanguagesChange,
  onLayoutModeChange,
  onTextChange,
  onApplyBulkEdit,
  onUndo,
  onExtract,
  onCancel,
  onCopy,
  onExportCurrent,
  onExportBatch,
  onCleanLineBreaks,
  onClearText,
  onShowOverlays,
  onDismissError,
}: OutputWorkbenchProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceValue, setReplaceValue] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);

  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const isRunning =
    progress.status === 'preparing' ||
    progress.status === 'loading' ||
    progress.status === 'recognizing';

  const matches = useMemo(
    () => findAllMatches(text, findQuery, caseSensitive),
    [text, findQuery, caseSensitive],
  );

  useEffect(() => {
    if (matches.length === 0) {
      setActiveMatchIndex(0);
    } else if (activeMatchIndex >= matches.length) {
      setActiveMatchIndex(0);
    }
  }, [matches.length, activeMatchIndex]);

  useEffect(() => {
    if (!exportOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setExportOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExportOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [exportOpen]);

  const selectMatchInEditor = (index: number) => {
    const match = matches[index];
    const textarea = textareaRef.current;
    if (!match || !textarea) return;
    textarea.focus();
    textarea.setSelectionRange(match.start, match.end);
  };

  useEffect(() => {
    if (!jumpRequest) return;
    const textarea = textareaRef.current;
    if (!textarea) return;
    const clampedStart = Math.max(0, Math.min(text.length, jumpRequest.start));
    const clampedEnd = Math.max(clampedStart, Math.min(text.length, jumpRequest.end));

    textarea.focus();
    textarea.setSelectionRange(clampedStart, clampedEnd);

    // Estimate vertical scroll position based on line ratio
    if (textarea.scrollHeight > textarea.clientHeight && text.length > 0) {
      const beforeText = text.slice(0, clampedStart);
      const lineIndex = beforeText.split('\n').length - 1;
      const totalLines = Math.max(1, text.split('\n').length);
      const targetTop = (lineIndex / totalLines) * textarea.scrollHeight - textarea.clientHeight / 3;
      textarea.scrollTop = Math.max(0, targetTop);
    }
  }, [jumpRequest, text]);

  const handlePrevMatch = () => {
    if (matches.length === 0) return;
    const nextIndex = (activeMatchIndex - 1 + matches.length) % matches.length;
    setActiveMatchIndex(nextIndex);
    selectMatchInEditor(nextIndex);
  };

  const handleNextMatch = () => {
    if (matches.length === 0) return;
    const nextIndex = (activeMatchIndex + 1) % matches.length;
    setActiveMatchIndex(nextIndex);
    selectMatchInEditor(nextIndex);
  };

  const handleReplaceCurrent = () => {
    const match = matches[activeMatchIndex];
    if (!match) return;
    const nextText = text.slice(0, match.start) + replaceValue + text.slice(match.end);
    onApplyBulkEdit(nextText, 'Undo Replace');
  };

  const handleReplaceAll = () => {
    const { nextText, count } = replaceAllMatches(
      text,
      findQuery,
      replaceValue,
      caseSensitive,
    );
    if (count > 0) {
      onApplyBulkEdit(nextText, `Undo Replace (${count})`);
    }
  };

  const fallbackDir = getComboDirection(selectedLanguages);
  const effectiveDir = detectTextDirection(text, fallbackDir);

  const hasText = text.length > 0;
  const isEmptySuccess =
    progress.status === 'success' && text.trim().length === 0 && !errorMessage;
  const isLowConfidence =
    confidence !== null && confidence > 0 && confidence < LOW_CONFIDENCE_THRESHOLD && hasText;

  return (
    <section
      aria-label="Extracted text"
      className="flex min-h-[420px] flex-col rounded-xl border border-slate-200 bg-white lg:min-h-[600px] dark:border-navy-muted dark:bg-navy-surface"
    >
      {/* Top Action & Multi-Language Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 px-4 py-2.5 dark:border-navy-muted">
        <div className="flex flex-wrap items-center gap-2">
          <LanguageMultiSelect
            selectedCodes={selectedLanguages}
            disabled={isRunning}
            onChange={onLanguagesChange}
          />
          <select
            aria-label="Page layout mode"
            value={layoutMode}
            disabled={isRunning}
            onChange={(event) => onLayoutModeChange(event.target.value as OcrLayoutMode)}
            title={OCR_LAYOUT_MODES.find((m) => m.value === layoutMode)?.hint}
            className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-navy transition-colors duration-150 hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-50 dark:border-navy-muted dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600"
          >
            {OCR_LAYOUT_MODES.map((mode) => (
              <option key={mode.value} value={mode.value}>
                {mode.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onToggleFind(!findOpen)}
            disabled={!hasText || isRunning}
            title="Find and replace (Ctrl/Cmd + F)"
            aria-label="Find and replace"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors duration-150 disabled:pointer-events-none disabled:opacity-40 ${
              findOpen
                ? 'border-brand-border bg-brand-soft text-brand dark:border-brand/60 dark:bg-orange-950/50 dark:text-orange-300'
                : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 hover:text-navy dark:border-navy-muted dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>

          {isRunning ? (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 text-sm font-medium text-red-700 transition-colors duration-150 hover:bg-red-100 active:scale-[0.99] whitespace-nowrap shrink-0 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onExtract}
              disabled={!hasImage}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
            >
              <ScanText className="h-4 w-4" aria-hidden="true" />
              <span>Extract Text</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Find & Replace Bar */}
      {findOpen && hasText && (
        <FindReplaceBar
          query={findQuery}
          replacement={replaceValue}
          caseSensitive={caseSensitive}
          matchCount={matches.length}
          activeMatchIndex={activeMatchIndex}
          onQueryChange={(value) => {
            setFindQuery(value);
            setActiveMatchIndex(0);
          }}
          onReplacementChange={setReplaceValue}
          onToggleCaseSensitive={() => setCaseSensitive((prev) => !prev)}
          onPrevMatch={handlePrevMatch}
          onNextMatch={handleNextMatch}
          onReplaceCurrent={handleReplaceCurrent}
          onReplaceAll={handleReplaceAll}
          onClose={() => onToggleFind(false)}
        />
      )}

      {/* Determinate Progress Bar */}
      {isRunning && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-slate-200 bg-[#F6F7FA] px-4 py-3 dark:border-navy-muted dark:bg-navy-deep/60"
        >
          <div className="mb-2 flex items-center justify-between gap-4 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-brand dark:text-brand-bright" aria-hidden="true" />
              <span>{progress.stageLabel}…</span>
            </span>
            <span className="font-mono font-medium text-slate-600 tabular-nums dark:text-slate-400">
              {progress.percent}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full origin-left rounded-full bg-brand transition-transform duration-200 ease-out"
              style={{ transform: `scaleX(${Math.max(0.04, progress.percent / 100)})` }}
            />
          </div>
        </div>
      )}

      {/* Error State Banner */}
      {(errorMessage || copyError) && (
        <div
          role="alert"
          className="mx-4 mt-4 flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50/80 px-3.5 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
            <p className="leading-snug">{errorMessage ?? copyError}</p>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error message"
            className="rounded p-1 text-red-600 transition-colors hover:bg-red-100 dark:text-red-400 dark:hover:bg-red-900/50"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* No Text Detected Notice */}
      {isEmptySuccess && (
        <div
          role="status"
          className="mx-4 mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
          <p className="leading-snug">
            No readable text was detected. Try switching layout to{' '}
            <span className="font-medium">Sparse Text</span> or{' '}
            <span className="font-medium">Single Block</span>, rotating, cropping closer to text,
            or toggling <span className="font-medium">Contrast / Invert</span>.
          </p>
        </div>
      )}

      {/* Auto-Invert Notice for Dark-Mode Screenshots */}
      {autoInverted && hasText && !errorMessage && (
        <div className="mx-4 mt-3 text-xs text-slate-500 dark:text-slate-400">
          Dark background detected — auto-inverted to dark-on-white for sharper recognition.
        </div>
      )}

      {/* Low Confidence Advisory with Direct Overlay Link */}
      {(isLowConfidence || lowConfidenceWordCount > 0) && hasText && !errorMessage && (
        <div className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/75 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
            <span>
              {lowConfidenceWordCount > 0 ? (
                <>
                  <span className="font-mono font-medium tabular-nums">
                    {lowConfidenceWordCount}
                  </span>{' '}
                  {lowConfidenceWordCount === 1 ? 'word' : 'words'} below{' '}
                  <span className="font-mono tabular-nums">{LOW_CONFIDENCE_THRESHOLD}%</span>{' '}
                  confidence
                </>
              ) : (
                <>
                  Low overall confidence (
                  <span className="font-mono tabular-nums">{confidence}%</span>) — review carefully
                </>
              )}
            </span>
          </div>
          {lowConfidenceWordCount > 0 && !showOverlay && (
            <button
              type="button"
              onClick={onShowOverlays}
              className="inline-flex items-center gap-1 font-medium text-amber-900 underline decoration-amber-400 underline-offset-2 hover:text-amber-700 dark:text-amber-200 dark:hover:text-white"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Highlight on image</span>
            </button>
          )}
        </div>
      )}

      {/* Main Editable Textarea / Empty State */}
      <div className="relative flex flex-1 flex-col">
        {!hasText && !isRunning ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
            <FileText className="mb-3 h-7 w-7 text-slate-300 dark:text-slate-600" aria-hidden="true" />
            <p className="font-display text-sm font-medium text-slate-700 dark:text-slate-200">
              {hasImage ? 'Ready to extract text' : 'Extracted text will appear here'}
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {hasImage
                ? 'Click Extract Text above or press Ctrl+Enter. Tip: crop to a column or table for cleaner results.'
                : 'Load one or more images on the left to crop, extract, verify confidence, and export privately.'}
            </p>
          </div>
        ) : null}

        <textarea
          ref={textareaRef}
          aria-label="Extracted text editor"
          dir={effectiveDir}
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          disabled={isRunning}
          spellCheck={selectedLanguages.includes('eng') && selectedLanguages.length === 1}
          placeholder=""
          className={`flex-1 resize-none bg-transparent p-4 sm:p-5 text-[15px] leading-relaxed text-navy focus:outline-none disabled:opacity-50 dark:text-slate-100 ${
            effectiveDir === 'rtl' ? 'text-right' : 'text-left'
          }`}
        />
      </div>

      {/* Bottom Metrics & Output Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-2.5 dark:border-navy-muted">
        {/* Clean Unboxed Tabular Metadata */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums dark:text-slate-400">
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
                  confidence >= 85
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : confidence >= LOW_CONFIDENCE_THRESHOLD
                      ? 'text-slate-600 dark:text-slate-300'
                      : 'text-amber-700 dark:text-amber-400'
                }
              >
                {confidence}% conf.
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
          {undoLabel ? (
            <button
              type="button"
              onClick={onUndo}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-navy-muted dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Undo2 className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <span>{undoLabel}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onCleanLineBreaks}
              disabled={!hasText || isRunning}
              title="Merge broken line wraps inside paragraphs while preserving blank-line breaks"
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <WrapText className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <span className="hidden sm:inline">Clean Breaks</span>
            </button>
          )}

          {/* Multi-Format Export Menu */}
          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              disabled={(!hasText && completedBatchCount === 0) || isRunning}
              aria-haspopup="menu"
              aria-expanded={exportOpen}
              onClick={() => setExportOpen((prev) => !prev)}
              className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <span>Export</span>
              <ChevronDown className="h-3 w-3 text-slate-400" aria-hidden="true" />
            </button>

            {exportOpen && (
              <div
                role="menu"
                className="absolute bottom-10 right-0 z-30 w-52 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg shadow-slate-900/10 dark:border-navy-muted dark:bg-navy-surface dark:shadow-black/40"
              >
                {hasText && (
                  <>
                    <p className="px-3 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Current Image
                    </p>
                    {(['txt', 'md', 'json'] as const).map((format) => (
                      <button
                        key={`current-${format}`}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setExportOpen(false);
                          onExportCurrent(format);
                        }}
                        className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <span>
                          {format === 'txt'
                            ? 'Plain Text'
                            : format === 'md'
                              ? 'Markdown'
                              : 'JSON (with boxes)'}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          .{format}
                        </span>
                      </button>
                    ))}
                  </>
                )}

                {completedBatchCount > 1 && (
                  <>
                    {hasText && (
                      <div className="my-1 border-t border-slate-100 dark:border-navy-muted" />
                    )}
                    <p className="px-3 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      All Processed ({completedBatchCount})
                    </p>
                    {(['txt', 'md', 'json'] as const).map((format) => (
                      <button
                        key={`batch-${format}`}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setExportOpen(false);
                          onExportBatch(format);
                        }}
                        className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <span>
                          Batch {format === 'txt' ? 'Text' : format === 'md' ? 'Markdown' : 'JSON'}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          .{format}
                        </span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClearText}
            disabled={!hasText || isRunning}
            aria-label="Clear extracted text"
            title="Clear text"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors duration-150 hover:bg-slate-100 hover:text-navy disabled:pointer-events-none disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onCopy}
            disabled={!hasText || isRunning}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors duration-150 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40 whitespace-nowrap shrink-0 ${
              copyState === 'copied'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50 dark:border-navy-muted dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700'
            }`}
          >
            {copyState === 'copied' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                <span>Copy Text</span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
