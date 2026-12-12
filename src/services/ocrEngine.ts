import { createWorker } from 'tesseract.js';
import type { LoggerMessage, Worker } from 'tesseract.js';
import { TESSERACT_STAGE_LABELS } from '../config/ocr';
import type {
  ExtractionProgress,
  ExtractionResult,
  LoadedImage,
  PreprocessOptions,
} from '../types/ocr';
import { prepareImageForOcr } from './imageProcessor';

export class OcrCancelledError extends Error {
  constructor() {
    super('Text extraction was cancelled.');
    this.name = 'OcrCancelledError';
  }
}

type ProgressCallback = (progress: ExtractionProgress) => void;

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

  private async ensureWorker(lang: string, jobId: number): Promise<Worker> {
    if (this.worker && this.workerLang === lang) {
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

    const nextWorker = await createWorker(lang, 1, {
      logger: this.handleLogger,
    });

    if (jobId !== this.activeJobId) {
      await nextWorker.terminate().catch(() => {});
      throw new OcrCancelledError();
    }

    this.worker = nextWorker;
    this.workerLang = lang;
    return nextWorker;
  }

  async recognize(
    image: LoadedImage,
    lang: string,
    preprocess: PreprocessOptions,
    onProgress: ProgressCallback,
  ): Promise<ExtractionResult> {
    const jobId = ++this.activeJobId;
    const startTime = performance.now();
    this.activeProgressHandler = onProgress;

    try {
      onProgress({
        status: 'preparing',
        stageLabel: preprocess.enhanceContrast || preprocess.rotation !== 0
          ? 'Preparing image'
          : 'Loading image',
        percent: 5,
      });

      const source = await prepareImageForOcr(image, preprocess);
      if (jobId !== this.activeJobId) {
        throw new OcrCancelledError();
      }

      onProgress({
        status: 'loading',
        stageLabel:
          this.workerLang === lang ? 'Engine ready' : 'Downloading language model',
        percent: this.workerLang === lang ? 15 : 10,
      });

      const worker = await this.ensureWorker(lang, jobId);
      if (jobId !== this.activeJobId) {
        throw new OcrCancelledError();
      }

      const result = await worker.recognize(source);
      if (jobId !== this.activeJobId) {
        throw new OcrCancelledError();
      }

      const durationMs = Math.round(performance.now() - startTime);
      const cleanedText = (result.data.text ?? '').replace(/\r\n/g, '\n').trim();
      const confidence = Math.max(
        0,
        Math.min(100, Math.round(result.data.confidence ?? 0)),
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
        language: lang,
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
          'Could not download the language model. Check your internet connection and try again.',
        );
      }

      throw new Error(
        `Text extraction failed (${message}). Try rotating the image or enabling Enhance Contrast.`,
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
