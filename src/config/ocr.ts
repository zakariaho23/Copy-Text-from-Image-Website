import type { LanguageOption, TextDirection } from '../types/ocr';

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
export const MIN_OCR_SHORT_SIDE_PX = 900;
export const MAX_UPSCALE_FACTOR = 3;
export const OCR_QUIET_PADDING_PX = 20;
export const MAX_HISTORY_ITEMS = 20;
export const MAX_BATCH_ITEMS = 30;
export const LOW_CONFIDENCE_THRESHOLD = 75;
export const MEDIUM_CONFIDENCE_THRESHOLD = 88;

export const OCR_LAYOUT_MODES: ReadonlyArray<{
  value: 'auto' | 'block' | 'sparse' | 'line' | 'column';
  label: string;
  psm: string;
  hint: string;
}> = [
  { value: 'auto', label: 'Auto Layout', psm: '3', hint: 'Best for general documents & mixed pages' },
  { value: 'block', label: 'Single Block', psm: '6', hint: 'Best for paragraphs & tight text crops' },
  { value: 'sparse', label: 'Sparse Text', psm: '11', hint: 'Best for UI screenshots, labels & forms' },
  { value: 'column', label: 'Single Column', psm: '4', hint: 'Best for receipts, lists & tables' },
  { value: 'line', label: 'Single Line', psm: '7', hint: 'Best for one-line crops & headlines' },
];

export const HISTORY_STORAGE_KEY = 'copy-text-ocr:history:v1';
export const PREFS_STORAGE_KEY = 'copy-text-ocr:prefs:v1';
export const THEME_STORAGE_KEY = 'copy-text-ocr:theme:v1';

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

export const LANGUAGE_PRESETS: ReadonlyArray<{ label: string; codes: string[] }> = [
  { label: 'Eng + Ara', codes: ['eng', 'ara'] },
  { label: 'Eng + Tur', codes: ['eng', 'tur'] },
  { label: 'Eng + Chi', codes: ['eng', 'chi_sim'] },
];

export function getLanguageOption(code: string): LanguageOption {
  return LANGUAGES.find((lang) => lang.code === code) ?? LANGUAGES[0];
}

export function normalizeLanguageCodes(codes: string[]): string[] {
  const validSet = new Set(LANGUAGES.map((l) => l.code));
  const unique = Array.from(new Set(codes.filter((c) => validSet.has(c))));
  return unique.length > 0 ? unique : ['eng'];
}

export function formatLanguageCombo(codeOrCombo: string): string {
  const codes = codeOrCombo.split('+').filter(Boolean);
  if (codes.length === 0) return LANGUAGES[0].label;
  return codes.map((code) => getLanguageOption(code).label).join(' + ');
}

export function formatLanguageShort(codes: string[]): string {
  const normalized = normalizeLanguageCodes(codes);
  if (normalized.length === 1) {
    return getLanguageOption(normalized[0]).label;
  }
  if (normalized.length === 2) {
    return `${getLanguageOption(normalized[0]).label} + ${getLanguageOption(normalized[1]).label}`;
  }
  return `${getLanguageOption(normalized[0]).label} +${normalized.length - 1}`;
}

export function getComboDirection(codes: string[]): TextDirection {
  if (codes.length === 0) return 'ltr';
  return getLanguageOption(codes[0]).dir;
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
