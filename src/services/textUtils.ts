import { formatLanguageCombo } from '../config/ocr';
import type { CropRect, ExportFormat, TextDirection, TextMetrics, WordBox } from '../types/ocr';

export function computeTextMetrics(text: string): TextMetrics {
  if (!text) {
    return { characters: 0, words: 0, lines: 0 };
  }

  const trimmed = text.trim();
  if (!trimmed) {
    return { characters: text.length, words: 0, lines: text.split('\n').length };
  }

  // Count CJK characters individually and non-CJK tokens by whitespace
  const cjkChars = trimmed.match(/[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF\uAC00-\uD7AF]/g)?.length ?? 0;
  const nonCjkText = trimmed.replace(/[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF\uAC00-\uD7AF]+/g, ' ').trim();
  const nonCjkWords = nonCjkText ? nonCjkText.split(/\s+/).filter(Boolean).length : 0;
  const words = cjkChars + nonCjkWords;
  const lines = text.split('\n').length;

  return {
    characters: text.length,
    words,
    lines,
  };
}

/**
 * Detects dominant RTL vs LTR reading direction from the first strong character
 * when multi-language OCR output might start in either script.
 */
export function detectTextDirection(
  text: string,
  fallback: TextDirection,
): TextDirection {
  if (!text || !text.trim()) return fallback;
  const strongMatch = text.match(/[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]|[A-Za-z\u00C0-\u024F\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/);
  if (!strongMatch) return fallback;
  return /[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/.test(strongMatch[0])
    ? 'rtl'
    : 'ltr';
}

export function cleanOcrLineBreaks(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';

  const paragraphs = normalized.split(/\n{2,}/);
  const cleaned = paragraphs.map((block) => {
    const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
    const merged: string[] = [];

    for (const line of lines) {
      const isListOrHeading = /^([-*•▪◦]|\d+[.)]|[a-zA-Z][.)])\s+/.test(line);

      if (merged.length === 0 || isListOrHeading) {
        merged.push(line);
      } else {
        const prev = merged[merged.length - 1];
        if (/[a-zA-Z\u00C0-\u024F]-$/.test(prev) && /^[a-z\u00C0-\u024F]/.test(line)) {
          merged[merged.length - 1] = prev.slice(0, -1) + line;
        } else {
          merged[merged.length - 1] = `${prev} ${line}`;
        }
      }
    }

    return merged.join('\n');
  });

  return cleaned.join('\n\n').replace(/[ \t]{2,}/g, ' ');
}

export interface TextMatch {
  start: number;
  end: number;
}

export function findAllMatches(
  text: string,
  query: string,
  caseSensitive: boolean,
): TextMatch[] {
  if (!query || !text) return [];
  const haystack = caseSensitive ? text : text.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  const matches: TextMatch[] = [];
  let cursor = 0;

  while (cursor <= haystack.length - needle.length) {
    const index = haystack.indexOf(needle, cursor);
    if (index === -1) break;
    matches.push({ start: index, end: index + needle.length });
    cursor = index + Math.max(1, needle.length);
  }

  return matches;
}

export function replaceAllMatches(
  text: string,
  query: string,
  replacement: string,
  caseSensitive: boolean,
): { nextText: string; count: number } {
  const matches = findAllMatches(text, query, caseSensitive);
  if (matches.length === 0) {
    return { nextText: text, count: 0 };
  }

  let result = '';
  let lastIndex = 0;
  for (const match of matches) {
    result += text.slice(lastIndex, match.start) + replacement;
    lastIndex = match.end;
  }
  result += text.slice(lastIndex);
  return { nextText: result, count: matches.length };
}

/**
 * Finds the character range inside `text` corresponding to a clicked OCR word box,
 * respecting duplicate-word occurrence order when multiple identical tokens exist.
 */
export function findWordRangeInText(
  text: string,
  targetWord: WordBox,
  allWords: WordBox[],
): TextMatch | null {
  const needle = targetWord.text.trim();
  if (!text || !needle) return null;

  // Count how many earlier word boxes share the same text (case-insensitive)
  const lowerNeedle = needle.toLowerCase();
  let occurrenceIndex = 0;
  for (const w of allWords) {
    if (w.id === targetWord.id) break;
    if (w.text.trim().toLowerCase() === lowerNeedle) {
      occurrenceIndex++;
    }
  }

  const exactMatches = findAllMatches(text, needle, true);
  if (exactMatches.length > 0) {
    return exactMatches[Math.min(occurrenceIndex, exactMatches.length - 1)];
  }

  const ciMatches = findAllMatches(text, needle, false);
  if (ciMatches.length > 0) {
    return ciMatches[Math.min(occurrenceIndex, ciMatches.length - 1)];
  }

  // Fallback: strip leading/trailing punctuation if OCR box included punctuation differently
  const stripped = needle.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (stripped && stripped !== needle) {
    const strippedMatches = findAllMatches(text, stripped, false);
    if (strippedMatches.length > 0) {
      return strippedMatches[Math.min(occurrenceIndex, strippedMatches.length - 1)];
    }
  }

  return null;
}

export interface ExportItemPayload {
  fileName: string;
  language: string;
  confidence: number | null;
  durationMs: number | null;
  text: string;
  crop: CropRect | null;
  words: WordBox[];
}

function sanitizeFileBase(rawName?: string): string {
  const base = rawName ? rawName.replace(/\.[^.]+$/, '') : 'extracted-text';
  return base.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'extracted-text';
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatExportContent(
  format: ExportFormat,
  items: ExportItemPayload[],
): string {
  const exportedAt = new Date().toISOString();

  if (format === 'txt') {
    if (items.length === 1) return items[0].text;
    return items
      .map((item) => `=== ${item.fileName} ===\n\n${item.text}`)
      .join('\n\n\n');
  }

  if (format === 'md') {
    const sections = items.map((item) => {
      const metrics = computeTextMetrics(item.text);
      const metaParts = [
        `Language: ${formatLanguageCombo(item.language)}`,
        `Words: ${metrics.words}`,
        item.confidence !== null ? `Confidence: ${item.confidence}%` : null,
        item.durationMs !== null ? `Duration: ${formatDuration(item.durationMs)}` : null,
      ].filter(Boolean);

      return `# ${item.fileName}\n\n_${metaParts.join(' · ')}_\n\n${item.text}`;
    });

    return sections.join('\n\n---\n\n') + '\n';
  }

  const payload = {
    exportedAt,
    count: items.length,
    items: items.map((item) => ({
      fileName: item.fileName,
      language: item.language,
      languageLabel: formatLanguageCombo(item.language),
      confidence: item.confidence,
      durationMs: item.durationMs,
      metrics: computeTextMetrics(item.text),
      crop: item.crop,
      text: item.text,
      words: item.words.map((w) => ({
        text: w.text,
        confidence: w.confidence,
        bbox: {
          x: Number(w.x.toFixed(4)),
          y: Number(w.y.toFixed(4)),
          width: Number(w.width.toFixed(4)),
          height: Number(w.height.toFixed(4)),
        },
      })),
    })),
  };

  return JSON.stringify(payload, null, 2);
}

export function downloadExport(
  format: ExportFormat,
  items: ExportItemPayload[],
  baseName?: string,
): void {
  if (items.length === 0) return;

  const mimeMap: Record<ExportFormat, string> = {
    txt: 'text/plain',
    md: 'text/markdown',
    json: 'application/json',
  };

  const name =
    items.length > 1
      ? `${sanitizeFileBase(baseName ?? 'ocr-batch')}-${items.length}-images.${format}`
      : `${sanitizeFileBase(items[0].fileName)}.${format}`;

  const content = formatExportContent(format, items);
  triggerDownload(content, name, mimeMap[format]);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

export function formatTimestamp(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60_000);

  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(new Date(timestamp));
}
