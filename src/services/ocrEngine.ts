import { createWorker } from 'tesseract.js';
import type { Block, LoggerMessage, PSM, Worker } from 'tesseract.js';
import {
  OCR_LAYOUT_MODES,
  TESSERACT_STAGE_LABELS,
  normalizeLanguageCodes,
} from '../config/ocr';
import type {
  CropRect,
  ExtractionProgress,
  ExtractionResult,
  LoadedImage,
  OcrLayoutMode,
  PreprocessOptions,
  WordBox,
} from '../types/ocr';
import { prepareImageForOcr } from './imageProcessor';

export class OcrCancelledError extends Error {
  constructor() {
    super('Text extraction was cancelled.');
    this.name = 'OcrCancelledError';
  }
}

type ProgressCallback = (progress: ExtractionProgress) => void;

function getPsmForLayoutMode(mode: OcrLayoutMode): PSM {
  const found = OCR_LAYOUT_MODES.find((item) => item.value === mode);
  return (found?.psm ?? '3') as PSM;
}

/**
 * Removes stray invisible control characters while preserving tabs, newlines,
 * and Arabic/Persian/CJK joiners (ZWNJ/ZWJ).
 */
function sanitizeOcrText(rawText: string): string {
  return rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    // Strip ASCII control chars except \t (09) and \n (0A) and BOM
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uFEFF]/g, '')
    // Trim trailing spaces on each line
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    // Collapse 3+ blank lines down to 2
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Maps Tesseract word bounding boxes from the padded OCR canvas back into
 * exact 0..1 coordinates on the displayed rotated source image.
 */
function extractNormalizedWords(
  blocks: Block[] | null | undefined,
  innerWidth: number,
  innerHeight: number,
  paddingPx: number,
  appliedCrop: CropRect,
): WordBox[] {
  if (!blocks || blocks.length === 0 || innerWidth <= 0 || innerHeight <= 0) {
    return [];
  }

  const words: WordBox[] = [];
  let index = 0;

  for (const block of blocks) {
    if (!block.paragraphs) continue;
    for (const paragraph of block.paragraphs) {
      if (!paragraph.lines) continue;
      for (const line of paragraph.lines) {
        if (!line.words) continue;
        for (const word of line.words) {
          const text = (word.text ?? '').trim();
          if (!text || !word.bbox) continue;

          // Subtract quiet-zone padding and clamp to actual image content box
          const x0 = Math.max(0, Math.min(innerWidth, word.bbox.x0 - paddingPx));
          const y0 = Math.max(0, Math.min(innerHeight, word.bbox.y0 - paddingPx));
          const x1 = Math.max(x0, Math.min(innerWidth, word.bbox.x1 - paddingPx));
          const y1 = Math.max(y0, Math.min(innerHeight, word.bbox.y1 - paddingPx));

          const relX = x0 / innerWidth;
          const relY = y0 / innerHeight;
          const relW = (x1 - x0) / innerWidth;
          const relH = (y1 - y0) / innerHeight;

          if (relW <= 0.001 || relH <= 0.001) continue;

          const rawConf = typeof word.confidence === 'number' && Number.isFinite(word.confidence)
            ? word.confidence
            : 0;

          words.push({
            id: `w-${index++}`,
            text,
            confidence: Math.max(0, Math.min(100, Math.round(rawConf))),
            x: appliedCrop.x + relX * appliedCrop.width,
            y: appliedCrop.y + relY * appliedCrop.height,
            width: relW * appliedCrop.width,
            height: relH * appliedCrop.height,
          });
        }
      }
    }
  }

  return words;
}

function computeReliableConfidence(rawPageConf: unknown, words: WordBox[], text: string): number {
  if (!text) return 0;

  if (words.length > 0) {
    let weightedSum = 0;
    let totalWeight = 0;
    for (const w of words) {
      const weight = Math.max(1, w.text.length);
      weightedSum += w.confidence * weight;
      totalWeight += weight;
    }
    if (totalWeight > 0) {
      return Math.max(0, Math.min(100, Math.round(weightedSum / totalWeight)));
    }
  }

  if (typeof rawPageConf === 'number' && Number.isFinite(rawPageConf) && rawPageConf >= 0) {
    return Math.max(0, Math.min(100, Math.round(rawPageConf)));
  }

  return 0;
}

class OcrEngine {
  private worker: Worker | null = null;
  private workerLang: string | null = null;
  private terminatingPromise: Promise<void> | null = null;
  private activeJobId = 0;
  private activeProgressHandler: ProgressCallback | null = null;

  private handleLogger = (message: LoggerMessage): void => {
    if (!this.activeProgressHandler) return;

    const rawStatus = (message.status || '').toLowerCase().trim();
    const stageLabel = TESSERACT_STAGE_LABELS[rawStatus] ?? 'Processing image';
    const rawProgress = typeof message.progress === 'number' && Number.isFinite(message.progress)
      ? message.progress
      : 0;
    const percent = Math.max(0, Math.min(100, Math.round(rawProgress * 100)));
    const isRecognizing = rawStatus.includes('recognizing');

    this.activeProgressHandler({
      status: isRecognizing ? 'recognizing' : 'loading',
      stageLabel,
      percent: isRecognizing ? percent : Math.min(percent, 95),
    });
  };

  private async waitForPendingTermination(): Promise<void> {
    if (this.terminatingPromise) {
      await this.terminatingPromise.catch(() => {});
      this.terminatingPromise = null;
    }
  }

  private async ensureWorker(langKey: string, jobId: number): Promise<Worker> {
    await this.waitForPendingTermination();

    if (jobId !== this.activeJobId) {
      throw new OcrCancelledError();
    }

    if (this.worker && this.workerLang === langKey) {
      return this.worker;
    }

    if (this.worker) {
      const staleWorker = this.worker;
      this.worker = null;
      this.workerLang = null;
      this.terminatingPromise = staleWorker.terminate().then(() => {}).catch(() => {});
      await this.waitForPendingTermination();
    }

    if (jobId !== this.activeJobId) {
      throw new OcrCancelledError();
    }

    const nextWorker = await createWorker(langKey, 1, {
      logger: this.handleLogger,
    });

    if (jobId !== this.activeJobId) {
      await nextWorker.terminate().catch(() => {});
      throw new OcrCancelledError();
    }

    this.worker = nextWorker;
    this.workerLang = langKey;
    return nextWorker;
  }

  async recognize(
    image: LoadedImage,
    langCodes: string[],
    preprocess: PreprocessOptions,
    layoutMode: OcrLayoutMode,
    onProgress: ProgressCallback,
  ): Promise<ExtractionResult> {
    const normalizedCodes = normalizeLanguageCodes(langCodes);
    const langKey = normalizedCodes.join('+');
    const jobId = ++this.activeJobId;
    const startTime = performance.now();
    this.activeProgressHandler = onProgress;

    try {
      onProgress({
        status: 'preparing',
        stageLabel: 'Preparing & optimizing image',
        percent: 5,
      });

      const prepared = await prepareImageForOcr(image, preprocess);
      if (jobId !== this.activeJobId) {
        throw new OcrCancelledError();
      }

      onProgress({
        status: 'loading',
        stageLabel:
          this.workerLang === langKey ? 'Engine ready' : 'Downloading language model',
        percent: this.workerLang === langKey ? 15 : 10,
      });

      const worker = await this.ensureWorker(langKey, jobId);
      if (jobId !== this.activeJobId) {
        throw new OcrCancelledError();
      }

      // Explicitly configure DPI, page segmentation mode, and spacing before every job
      await worker.setParameters({
        tessedit_pageseg_mode: getPsmForLayoutMode(layoutMode),
        user_defined_dpi: '300',
        preserve_interword_spaces: layoutMode === 'column' || layoutMode === 'sparse' ? '1' : '0',
      });

      if (jobId !== this.activeJobId) {
        throw new OcrCancelledError();
      }

      const result = await worker.recognize(
        prepared.source,
        {},
        { text: true, blocks: true },
      );

      if (jobId !== this.activeJobId) {
        throw new OcrCancelledError();
      }

      const durationMs = Math.round(performance.now() - startTime);
      const cleanedText = sanitizeOcrText(result.data.text ?? '');
      const words = extractNormalizedWords(
        result.data.blocks,
        prepared.innerWidth,
        prepared.innerHeight,
        prepared.paddingPx,
        prepared.appliedCrop,
      );
      const confidence = computeReliableConfidence(
        result.data.confidence,
        words,
        cleanedText,
      );

      onProgress({
        status: 'success',
        stageLabel: 'Extraction complete',
        percent: 100,
      });

      return {
        text: cleanedText,
        confidence,
        durationMs,
        language: langKey,
        layoutMode,
        autoInverted: prepared.autoInverted,
        words,
        ocrWidth: prepared.innerWidth,
        ocrHeight: prepared.innerHeight,
      };
    } catch (error) {
      if (error instanceof OcrCancelledError || jobId !== this.activeJobId) {
        throw new OcrCancelledError();
      }

      const message =
        error instanceof Error && error.message
          ? error.message
          : 'Unexpected OCR failure.';

      if (message.toLowerCase().includes('network') || message.toLowerCase().includes('fetch')) {
        throw new Error(
          'Could not download the selected language model. Check your internet connection and try again.',
        );
      }

      throw new Error(
        `Text extraction failed (${message}). Try switching Layout Mode, cropping closer to text, or toggling Contrast/Invert.`,
      );
    } finally {
      if (jobId === this.activeJobId) {
        this.activeProgressHandler = null;
      }
    }
  }

  async cancel(): Promise<void> {
    this.activeJobId += 1;
    this.activeProgressHandler = null;
    if (this.worker) {
      const activeWorker = this.worker;
      this.worker = null;
      this.workerLang = null;
      this.terminatingPromise = activeWorker.terminate().then(() => {}).catch(() => {});
      await this.waitForPendingTermination();
    }
  }

  async dispose(): Promise<void> {
    await this.cancel();
  }
}

export const ocrEngine = new OcrEngine();
