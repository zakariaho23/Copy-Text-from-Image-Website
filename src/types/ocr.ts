export type TextDirection = 'ltr' | 'rtl';
export type ThemeMode = 'light' | 'dark';
export type ExportFormat = 'txt' | 'md' | 'json';

export interface LanguageOption {
  code: string;
  label: string;
  nativeName: string;
  dir: TextDirection;
  group: 'primary' | 'additional';
}

export type RotationDegrees = 0 | 90 | 180 | 270;

/** Normalized rectangle in 0..1 coordinates relative to the displayed (rotated) image. */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Alias kept for compatibility with synced CropOverlay component. */
export type CropRegion = CropRect;

/** Normalized word bounding box in 0..1 coordinates relative to the displayed (rotated) image. */
export interface WordBox {
  id: string;
  text: string;
  confidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LoadedImage {
  id: string;
  file: File;
  objectUrl: string;
  name: string;
  size: number;
  mimeType: string;
  width: number;
  height: number;
}

export type OcrLayoutMode = 'auto' | 'block' | 'sparse' | 'line' | 'column';

export interface PreprocessOptions {
  rotation: RotationDegrees;
  skewAngle: number;
  enhanceContrast: boolean;
  invertColors: boolean;
  brightness: number; // -50 to +50 (0 = unchanged)
  threshold: number; // 0 = off, 10..95 = binary cutoff %
  crop: CropRect | null;
}

export interface PreparedImage {
  source: HTMLCanvasElement;
  width: number;
  height: number;
  innerWidth: number;
  innerHeight: number;
  paddingPx: number;
  appliedCrop: CropRect;
  autoInverted: boolean;
  upscaled: boolean;
}

export type ExtractionStatus =
  | 'idle'
  | 'preparing'
  | 'loading'
  | 'recognizing'
  | 'success'
  | 'error';

export interface ExtractionProgress {
  status: ExtractionStatus;
  stageLabel: string;
  percent: number;
}

export interface ExtractionResult {
  text: string;
  confidence: number;
  durationMs: number;
  language: string;
  layoutMode: OcrLayoutMode;
  autoInverted: boolean;
  words: WordBox[];
  ocrWidth: number;
  ocrHeight: number;
}

export interface BatchItem {
  id: string;
  image: LoadedImage;
  rotation: RotationDegrees;
  skewAngle: number;
  enhanceContrast: boolean;
  invertColors: boolean;
  brightness: number;
  threshold: number;
  crop: CropRect | null;
  status: 'idle' | 'queued' | 'running' | 'success' | 'error';
  progress: ExtractionProgress;
  text: string;
  textBeforeUndo: string | null;
  undoLabel: string | null;
  confidence: number | null;
  durationMs: number | null;
  words: WordBox[];
  languageCombo: string | null;
  autoInverted: boolean;
  errorMessage: string | null;
}

export interface HistoryEntry {
  id: string;
  fileName: string;
  language: string;
  text: string;
  confidence: number;
  createdAt: number;
  charCount: number;
  wordCount: number;
}

export interface TextMetrics {
  characters: number;
  words: number;
  lines: number;
}
