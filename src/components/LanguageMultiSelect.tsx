import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Languages } from 'lucide-react';
import {
  LANGUAGES,
  LANGUAGE_PRESETS,
  formatLanguageShort,
  normalizeLanguageCodes,
} from '../config/ocr';

interface LanguageMultiSelectProps {
  selectedCodes: string[];
  disabled?: boolean;
  onChange: (nextCodes: string[]) => void;
}

export function LanguageMultiSelect({
  selectedCodes,
  disabled = false,
  onChange,
}: LanguageMultiSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const normalized = normalizeLanguageCodes(selectedCodes);
  const primaryLanguages = LANGUAGES.filter((item) => item.group === 'primary');
  const additionalLanguages = LANGUAGES.filter((item) => item.group === 'additional');

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const toggleCode = (code: string) => {
    if (normalized.includes(code)) {
      if (normalized.length === 1) return; // Always keep at least 1 language active
      onChange(normalized.filter((c) => c !== code));
    } else {
      onChange([...normalized, code]);
    }
  };

  const isPresetActive = (codes: string[]) =>
    codes.length === normalized.length && codes.every((c) => normalized.includes(c));

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="inline-flex h-9 max-w-[230px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 transition-colors duration-150 hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600"
      >
        <Languages className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
        <span className="truncate">{formatLanguageShort(normalized)}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Select one or more OCR languages"
          className="absolute left-0 top-11 z-40 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg shadow-slate-900/8 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40"
        >
          <div className="border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Combine Languages
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Pick one or more languages for mixed-script documents.
            </p>
            <div className="mt-2.5 flex items-center gap-1.5">
              {LANGUAGE_PRESETS.map((preset) => {
                const active = isPresetActive(preset.codes);
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onChange(preset.codes)}
                    className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors duration-150 whitespace-nowrap ${
                      active
                        ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto p-1.5">
            <p className="px-2 pb-1 pt-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Featured
            </p>
            {primaryLanguages.map((lang) => {
              const checked = normalized.includes(lang.code);
              const isOnlyOne = checked && normalized.length === 1;
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="option"
                  aria-selected={checked}
                  disabled={isOnlyOne}
                  onClick={() => toggleCode(lang.code)}
                  className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm transition-colors duration-150 ${
                    checked
                      ? 'bg-blue-50/80 text-slate-900 dark:bg-blue-950/40 dark:text-slate-100'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  } ${isOnlyOne ? 'cursor-default' : ''}`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        checked
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />}
                    </span>
                    <span className="truncate font-medium">{lang.label}</span>
                  </span>
                  <span className="ml-2 text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    {lang.nativeName}
                  </span>
                </button>
              );
            })}

            <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />
            <p className="px-2 pb-1 pt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              More Languages
            </p>
            {additionalLanguages.map((lang) => {
              const checked = normalized.includes(lang.code);
              const isOnlyOne = checked && normalized.length === 1;
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="option"
                  aria-selected={checked}
                  disabled={isOnlyOne}
                  onClick={() => toggleCode(lang.code)}
                  className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm transition-colors duration-150 ${
                    checked
                      ? 'bg-blue-50/80 text-slate-900 dark:bg-blue-950/40 dark:text-slate-100'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        checked
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />}
                    </span>
                    <span className="truncate font-medium">{lang.label}</span>
                  </span>
                  <span className="ml-2 text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    {lang.nativeName}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
