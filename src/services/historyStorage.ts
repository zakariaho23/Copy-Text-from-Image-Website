import {
  HISTORY_STORAGE_KEY,
  MAX_HISTORY_ITEMS,
  PREFS_STORAGE_KEY,
  THEME_STORAGE_KEY,
  normalizeLanguageCodes,
} from '../config/ocr';
import type { HistoryEntry, ThemeMode } from '../types/ocr';

const MAX_STORED_TEXT_LENGTH = 50_000;

function isValidHistoryEntry(value: unknown): value is HistoryEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.fileName === 'string' &&
    typeof entry.language === 'string' &&
    typeof entry.text === 'string' &&
    typeof entry.confidence === 'number' &&
    typeof entry.createdAt === 'number' &&
    typeof entry.charCount === 'number' &&
    typeof entry.wordCount === 'number'
  );
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidHistoryEntry).slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  try {
    const safeEntries = entries.slice(0, MAX_HISTORY_ITEMS).map((item) => ({
      ...item,
      text: item.text.slice(0, MAX_STORED_TEXT_LENGTH),
    }));
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(safeEntries));
  } catch {
    // Ignore storage quota or private-mode restriction gracefully
  }
}

export interface StoredPreferences {
  languages: string[];
  enhanceContrast: boolean;
  layoutMode: 'auto' | 'block' | 'sparse' | 'line' | 'column';
}

const VALID_LAYOUT_MODES = new Set(['auto', 'block', 'sparse', 'line', 'column']);

export function loadPreferences(): Partial<StoredPreferences> {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const prefs: Partial<StoredPreferences> = {};

    if (Array.isArray(parsed.languages)) {
      const codes = parsed.languages.filter((item): item is string => typeof item === 'string');
      prefs.languages = normalizeLanguageCodes(codes);
    } else if (typeof parsed.language === 'string') {
      prefs.languages = normalizeLanguageCodes(parsed.language.split('+'));
    }

    if (typeof parsed.enhanceContrast === 'boolean') {
      prefs.enhanceContrast = parsed.enhanceContrast;
    }

    if (typeof parsed.layoutMode === 'string' && VALID_LAYOUT_MODES.has(parsed.layoutMode)) {
      prefs.layoutMode = parsed.layoutMode as StoredPreferences['layoutMode'];
    }
    return prefs;
  } catch {
    return {};
  }
}

export function savePreferences(prefs: StoredPreferences): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage restriction
  }
}

export function loadInitialTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
  } catch {
    // Ignore storage error
  }
  return 'light';
}

export function saveTheme(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage restriction
  }
}
