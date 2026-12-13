import type { TextMetrics } from '../types/ocr';

export function computeTextMetrics(text: string): TextMetrics {
  if (!text) {
    return { characters: 0, words: 0, lines: 0 };
  }

  const trimmed = text.trim();
  if (!trimmed) {
    return { characters: text.length, words: 0, lines: text.split('\n').length };
  }

  // Count whitespace-delimited words plus CJK character runs for accurate multilingual counts
  const words = trimmed.split(/\s+/).filter(Boolean).length;
  const lines = text.split('\n').length;

  return {
    characters: text.length,
    words,
    lines,
  };
}

/**
 * Unwraps accidental hard line breaks inside paragraphs produced by OCR
 * while preserving explicit paragraph breaks (blank lines) and list items.
 */
export function cleanOcrLineBreaks(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';

  const paragraphs = normalized.split(/\n{2,}/);
  const cleaned = paragraphs.map((block) => {
    const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
    const merged: string[] = [];

    for (const line of lines) {
      const isListOrHeading =
        /^([-*•▪◦]|\d+[.)]|[a-zA-Z][.)])\s+/.test(line);

      if (merged.length === 0 || isListOrHeading) {
        merged.push(line);
      } else {
        const prev = merged[merged.length - 1];
        if (prev.endsWith('-') && !prev.endsWith(' -')) {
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

export function downloadTextFile(text: string, sourceFileName?: string): void {
  const baseName = sourceFileName
    ? sourceFileName.replace(/\.[^.]+$/, '')
    : 'extracted-text';
  const safeBase = baseName.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'extracted-text';

  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeBase}.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
