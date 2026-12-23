import { createWorker } from 'tesseract.js';
import type { Block, LoggerMessage, Worker } from 'tesseract.js';
import { TESSERACT_STAGE_LABELS, normalizeLanguageCodes } from '../config/ocr';
import type {
  CropRect,
  ExtractionProgress,
  ExtractionResult,
  LoadedImage,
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

function extractNormalizedWords(
  blocks: Block[] | null | undefined,
  ocrWidth: number,
  ocrHeight: number,
  appliedCrop: CropRect,
): WordBox[] {
  if (!blocks || blocks.length === 0 || ocrWidth <= 0 || ocrHeight <= 0) {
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

          const x0 = Math.max(0, Math.min(ocrWidth, word.bbox.x0));
          const y0 = Math.max(0, Math.min(ocrHeight, word.bbox.y0));
          const x1 = Math.max(x0, Math.min(ocrWidth, word.bbox.x1));
          const y1 = Math.max(y0, Math.min(ocrHeight, word.bbox.y1));

          const relX = x0 / ocrWidth;
          const relY = y0 / ocrHeight;
          const relW = (x1 - x0) / ocrWidth;
          const relH = (y1 - y0) / ocrHeight;

          if (relW <= 0.001 || relH <= 0.001) continue;

          words.push({
            id: `w-${index++}`,
            text,
            confidence: Math.max(0, Math.min(100, Math.round(word.confidence ?? 0))),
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

class OcrEngine {
  private worker: Worker | null = null;
  private workerLang: string | null = null;
  private activeJobId = 0;
  private activeProgressHandler: ProgressCallback | null = null;

  private handleLogger = (message: LoggerMessage): void => {
    if (!this.activeProgressHandler) return;

    const rawStatus = (message.status || '').toLowerCase().trim();
    const stageLabel = TESSERACT_STAGE_LABELS[rawStatus] ?? 'Processing image';
    const rawProgress = typeof message.progress === 'number' ? message.progress : 0;
    const percent = Math.max(0, Math.min(100, Math.round(rawProgress * 100)));
    const isRecognizing = rawStatus.includes('recognizing');

    this.activeProgressHandler({
      status: isRecognizing ? 'recognizing' : 'loading',
      stageLabel,
      percent: isRecognizing ? percent : Math.min(percent, 95),
    });
  };

  private async ensureWorker(langKey: string, jobId: number): Promise<Worker> {
    if (this.worker && this.workerLang === langKey) {
      return this.worker;
    }

    if (this.worker) {
      const staleWorker = this.worker;
      this.worker = null;
      this.workerLang = null;
      await staleWorker.terminate().catch(() => {});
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
    onProgress: ProgressCallback,
  ): Promise<ExtractionResult> {
    const normalizedCodes = normalizeLanguageCodes(langCodes);
    const langKey = normalizedCodes.join('+');
    const jobId = ++this.activeJobId;
    const startTime = performance.now();
    this.activeProgressHandler = onProgress;

    try {
      const hasTransform =
        preprocess.enhanceContrast || preprocess.rotation !== 0 || preprocess.crop !== null;

      onProgress({
        status: 'preparing',
        stageLabel: hasTransform ? 'Preparing image' : 'Loading image',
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

      const result = await worker.recognize(
        prepared.source,
        {},
        { text: true, blocks: true },
      );

      if (jobId !== this.activeJobId) {
        throw new OcrCancelledError();
      }

      const durationMs = Math.round(performance.now() - startTime);
      const cleanedText = (result.data.text ?? '').replace(/\r\n/g, '\n').trim();
      const confidence = Math.max(
        0,
        Math.min(100, Math.round(result.data.confidence ?? 0)),
      );
      const words = extractNormalizedWords(
        result.data.blocks,
        prepared.width,
        prepared.height,
        prepared.appliedCrop,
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
        words,
        ocrWidth: prepared.width,
        ocrHeight: prepared.height,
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
        `Text extraction failed (${message}). Try rotating, cropping closer to text, or enabling Enhance Contrast.`,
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
      await activeWorker.terminate().catch(() => {});
    }
  }

  async dispose(): Promise<void> {
    await this.cancel();
  }
}

export const ocrEngine = new OcrEngine();
