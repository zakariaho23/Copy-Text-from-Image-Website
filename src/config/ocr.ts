import type { LanguageOption } from '../types/ocr';

export const ACCEPTED_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/bmp',
  'image/gif',
] as const;

export const ACCEPTED_FILE_EXTENSIONS = '.png,.jpg,.jpeg,.webp,.bmp,.gif';

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_OCR_DIMENSION_PX = 3200;
export const MAX_HISTORY_ITEMS = 15;
export const HISTORY_STORAGE_KEY = 'copy-text-ocr:history:v1';
export const PREFS_STORAGE_KEY = 'copy-text-ocr:prefs:v1';

export const LANGUAGES: readonly LanguageOption[] = [
  { code: 'eng', label: 'English', nativeName: 'English', dir: 'ltr', group: 'primary' },
  { code: 'tur', label: 'Turkish', nativeName: 'Türkçe', dir: 'ltr', group: 'primary' },
  { code: 'ara', label: 'Arabic', nativeName: 'العربية', dir: 'rtl', group: 'primary' },
  { code: 'chi_sim', label: 'Chinese (Simplified)', nativeName: '简体中文', dir: 'ltr', group: 'primary' },
  { code: 'spa', label: 'Spanish', nativeName: 'Español', dir: 'ltr', group: 'additional' },
  { code: 'fra', label: 'French', nativeName: 'Français', dir: 'ltr', group: 'additional' },
  { code: 'deu', label: 'German', nativeName: 'Deutsch', dir: 'ltr', group: 'additional' },
  { code: 'jpn', label: 'Japanese', nativeName: '日本語', dir: 'ltr', group: 'additional' },
  { code: 'kor', label: 'Korean', nativeName: '한국어', dir: 'ltr', group: 'additional' },
  { code: 'rus', label: 'Russian', nativeName: 'Русский', dir: 'ltr', group: 'additional' },
] as const;

export function getLanguageOption(code: string): LanguageOption {
  return LANGUAGES.find((lang) => lang.code === code) ?? LANGUAGES[0];
}

export const TESSERACT_STAGE_LABELS: Record<string, string> = {
  'loading tesseract core': 'Loading OCR runtime',
  'initializing tesseract': 'Initializing engine',
  'initialized tesseract': 'Engine ready',
  'loading language traineddata': 'Downloading language model',
  'loaded language traineddata': 'Language model cached',
  'initializing api': 'Preparing recognition pipeline',
  'initialized api': 'Starting recognition',
  'recognizing text': 'Reading text from image',
};
