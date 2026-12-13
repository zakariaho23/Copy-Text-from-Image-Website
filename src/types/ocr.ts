export type TextDirection = 'ltr' | 'rtl';

export interface LanguageOption {
  code: string;
  label: string;
  nativeName: string;
  dir: TextDirection;
  group: 'primary' | 'additional';
}

export type RotationDegrees = 0 | 90 | 180 | 270;

export interface CropRegion {
  /** Normalized 0..1 coordinates relative to the rotated image */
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

export interface PreprocessOptions {
  rotation: RotationDegrees;
  enhanceContrast: boolean;
  crop?: CropRegion | null;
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
