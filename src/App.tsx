import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  ACCEPTED_FILE_EXTENSIONS,
  LOW_CONFIDENCE_THRESHOLD,
  MAX_BATCH_ITEMS,
  MAX_HISTORY_ITEMS,
  normalizeLanguageCodes,
} from './config/ocr';
import type {
  BatchItem,
  CropRect,
  ExportFormat,
  ExtractionProgress,
  HistoryEntry,
  OcrLayoutMode,
  RotationDegrees,
  ThemeMode,
  WordBox,
} from './types/ocr';
import {
  createLoadedImage,
  detectSkewAngle,
  ImageValidationError,
} from './services/imageProcessor';
import { OcrCancelledError, ocrEngine } from './services/ocrEngine';
import { copyToClipboard } from './services/clipboard';
import {
  cleanOcrLineBreaks,
  computeTextMetrics,
  downloadExport,
  findWordRangeInText,
} from './services/textUtils';
import type { ExportItemPayload } from './services/textUtils';
import {
  loadHistory,
  loadInitialTheme,
  loadPreferences,
  saveHistory,
  savePreferences,
  saveTheme,
} from './services/historyStorage';
import { TopBar } from './components/TopBar';
import { BatchQueueBar } from './components/BatchQueueBar';
import { ImageWorkspace } from './components/ImageWorkspace';
import { OutputWorkbench } from './components/OutputWorkbench';
import { HistoryDrawer } from './components/HistoryDrawer';
import { ShortcutModal } from './components/ShortcutModal';
import { CameraCaptureModal } from './components/CameraCaptureModal';
import { UrlImportModal } from './components/UrlImportModal';
import { OfflineBanner } from './components/OfflineBanner';
import { Footer } from './components/Footer';

const IDLE_PROGRESS: ExtractionProgress = {
  status: 'idle',
  stageLabel: '',
  percent: 0,
};

function makeBatchItemId(): string {
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function App() {
  const initialPrefs = useMemo(() => loadPreferences(), []);

  const [theme, setTheme] = useState<ThemeMode>(() => loadInitialTheme());
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(
    initialPrefs.languages ?? ['eng'],
  );
  const [defaultEnhanceContrast, setDefaultEnhanceContrast] = useState<boolean>(
    initialPrefs.enhanceContrast ?? false,
  );
  const [layoutMode, setLayoutMode] = useState<OcrLayoutMode>(
    initialPrefs.layoutMode ?? 'auto',
  );

  const [items, setItems] = useState<BatchItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isBatchRunning, setIsBatchRunning] = useState(false);

  // Fallback text buffer when restoring a history item without an active image
  const [standaloneText, setStandaloneText] = useState('');
  const [standaloneConfidence, setStandaloneConfidence] = useState<number | null>(null);
  const [standaloneUndo, setStandaloneUndo] = useState<{
    text: string;
    label: string;
  } | null>(null);

  const [cropMode, setCropMode] = useState(false);
  const [showOverlay, setShowOverlay] = useState(false);
  const [overlayLowOnly, setOverlayLowOnly] = useState(true);
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [jumpRequest, setJumpRequest] = useState<{
    start: number;
    end: number;
    nonce: number;
  } | null>(null);
  const [isDetectingSkew, setIsDetectingSkew] = useState(false);
  const [findOpen, setFindOpen] = useState(false);

  const [globalError, setGlobalError] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [copyError, setCopyError] = useState<string | null>(null);

  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [urlOpen, setUrlOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const batchCancelRef = useRef(false);
  const itemsRef = useRef<BatchItem[]>([]);

  itemsRef.current = items;

  const activeItem = useMemo(
    () => items.find((item) => item.id === activeId) ?? null,
    [items, activeId],
  );

  const isAnyRunning =
    isBatchRunning || items.some((item) => item.status === 'running');

  const displayText = activeItem ? activeItem.text : standaloneText;
  const displayConfidence = activeItem ? activeItem.confidence : standaloneConfidence;
  const displayDurationMs = activeItem ? activeItem.durationMs : null;
  const displayProgress = activeItem ? activeItem.progress : IDLE_PROGRESS;
  const displayError = activeItem?.errorMessage ?? globalError;
  const displayUndoLabel = activeItem
    ? activeItem.undoLabel
    : (standaloneUndo?.label ?? null);

  const displayWords = activeItem?.words ?? [];
  const lowConfidenceWordCount = useMemo(
    () => displayWords.filter((w) => w.confidence < LOW_CONFIDENCE_THRESHOLD).length,
    [displayWords],
  );

  const completedBatchCount = useMemo(
    () => items.filter((item) => item.status === 'success' && item.text.trim().length > 0).length,
    [items],
  );

  const metrics = useMemo(() => computeTextMetrics(displayText), [displayText]);

  // Sync Tailwind v4 class-based dark theme
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveTheme(theme);
  }, [theme]);

  // Persist user preferences
  useEffect(() => {
    savePreferences({
      languages: selectedLanguages,
      enhanceContrast: defaultEnhanceContrast,
      layoutMode,
    });
  }, [selectedLanguages, defaultEnhanceContrast, layoutMode]);

  // Persist history
  useEffect(() => {
    saveHistory(history);
  }, [history]);

  // Cleanup ObjectURLs and OCR worker on unmount
  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      for (const item of itemsRef.current) {
        URL.revokeObjectURL(item.image.objectUrl);
      }
      void ocrEngine.dispose();
    };
  }, []);

  const updateItem = useCallback(
    (id: string, updater: (item: BatchItem) => BatchItem) => {
      setItems((prev) => prev.map((item) => (item.id === id ? updater(item) : item)));
    },
    [],
  );

  const handleLoadFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setGlobalError(null);
      setCopyError(null);

      const remainingSlots = MAX_BATCH_ITEMS - itemsRef.current.length;
      if (remainingSlots <= 0) {
        setGlobalError(
          `Batch limit reached (${MAX_BATCH_ITEMS} images). Remove an image or clear the queue to add more.`,
        );
        return;
      }

      const filesToLoad = files.slice(0, remainingSlots);
      const errors: string[] = [];
      const created: BatchItem[] = [];

      for (const file of filesToLoad) {
        try {
          const loaded = await createLoadedImage(file);
          created.push({
            id: makeBatchItemId(),
            image: loaded,
            rotation: 0,
            skewAngle: 0,
            enhanceContrast: defaultEnhanceContrast,
            invertColors: false,
            brightness: 0,
            threshold: 0,
            crop: null,
            status: 'idle',
            progress: IDLE_PROGRESS,
            text: '',
            textBeforeUndo: null,
            undoLabel: null,
            confidence: null,
            durationMs: null,
            words: [],
            languageCombo: null,
            autoInverted: false,
            errorMessage: null,
          });
        } catch (error) {
          errors.push(
            error instanceof ImageValidationError
              ? `${file.name}: ${error.message}`
              : `${file.name}: Could not open image.`,
          );
        }
      }

      if (created.length > 0) {
        setItems((prev) => [...prev, ...created]);
        setActiveId((current) => current ?? created[0].id);
        // Select the newly dropped single image for immediate focus
        if (created.length === 1) {
          setActiveId(created[0].id);
          setCropMode(false);
          setShowOverlay(false);
        }
        setStandaloneText('');
        setStandaloneConfidence(null);
        setStandaloneUndo(null);
      }

      if (files.length > remainingSlots) {
        errors.push(`Only ${remainingSlots} image(s) added due to the ${MAX_BATCH_ITEMS}-image limit.`);
      }

      if (errors.length > 0) {
        setGlobalError(errors.join(' '));
      }
    },
    [defaultEnhanceContrast],
  );

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    if (selected.length > 0) {
      void handleLoadFiles(selected);
    }
    event.target.value = '';
  };

  const handleTriggerUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleRemoveItem = useCallback(
    (id: string) => {
      if (isAnyRunning) return;
      const target = itemsRef.current.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.image.objectUrl);
      }

      setItems((prev) => {
        const next = prev.filter((item) => item.id !== id);
        if (activeId === id) {
          setActiveId(next[0]?.id ?? null);
          setCropMode(false);
          setShowOverlay(false);
        }
        return next;
      });
    },
    [activeId, isAnyRunning],
  );

  const handleClearQueue = useCallback(() => {
    if (isAnyRunning) return;
    for (const item of itemsRef.current) {
      URL.revokeObjectURL(item.image.objectUrl);
    }
    setItems([]);
    setActiveId(null);
    setCropMode(false);
    setShowOverlay(false);
    setGlobalError(null);
  }, [isAnyRunning]);

  const handleSelectItem = useCallback((id: string) => {
    setActiveId(id);
    setCropMode(false);
    setSelectedWordId(null);
    setCopyState('idle');
    setCopyError(null);
  }, []);

  const handleRotateLeft = useCallback(() => {
    if (!activeItem) return;
    updateItem(activeItem.id, (item) => ({
      ...item,
      rotation: (((item.rotation - 90) % 360 + 360) % 360) as RotationDegrees,
      skewAngle: 0,
      crop: null,
      words: [],
    }));
    setSelectedWordId(null);
    setShowOverlay(false);
  }, [activeItem, updateItem]);

  const handleRotateRight = useCallback(() => {
    if (!activeItem) return;
    updateItem(activeItem.id, (item) => ({
      ...item,
      rotation: ((item.rotation + 90) % 360) as RotationDegrees,
      skewAngle: 0,
      crop: null,
      words: [],
    }));
    setSelectedWordId(null);
    setShowOverlay(false);
  }, [activeItem, updateItem]);

  const handleSkewChange = useCallback(
    (angle: number) => {
      if (!activeItem) return;
      const clamped = Math.max(-15, Math.min(15, angle));
      updateItem(activeItem.id, (item) => ({
        ...item,
        skewAngle: clamped,
        crop: null,
        words: [],
      }));
      setSelectedWordId(null);
      setShowOverlay(false);
    },
    [activeItem, updateItem],
  );

  const handleAutoDeskew = useCallback(async () => {
    if (!activeItem || isAnyRunning || isDetectingSkew) return;
    setIsDetectingSkew(true);
    setGlobalError(null);
    try {
      const detected = await detectSkewAngle(activeItem.image, activeItem.rotation);
      updateItem(activeItem.id, (item) => ({
        ...item,
        skewAngle: detected,
        crop: detected !== item.skewAngle ? null : item.crop,
        words: detected !== item.skewAngle ? [] : item.words,
      }));
      if (detected !== activeItem.skewAngle) {
        setSelectedWordId(null);
        setShowOverlay(false);
      }
    } catch {
      setGlobalError('Could not analyze text tilt on this image.');
    } finally {
      setIsDetectingSkew(false);
    }
  }, [activeItem, isAnyRunning, isDetectingSkew, updateItem]);

  const handleBrightnessChange = useCallback(
    (value: number) => {
      if (!activeItem) return;
      updateItem(activeItem.id, (item) => ({ ...item, brightness: value }));
    },
    [activeItem, updateItem],
  );

  const handleThresholdChange = useCallback(
    (value: number) => {
      if (!activeItem) return;
      updateItem(activeItem.id, (item) => ({ ...item, threshold: value }));
    },
    [activeItem, updateItem],
  );

  const handleResetAdjustments = useCallback(() => {
    if (!activeItem) return;
    updateItem(activeItem.id, (item) => ({
      ...item,
      skewAngle: 0,
      brightness: 0,
      threshold: 0,
      crop: Math.abs(item.skewAngle) >= 0.05 ? null : item.crop,
      words: Math.abs(item.skewAngle) >= 0.05 ? [] : item.words,
    }));
    if (Math.abs(activeItem.skewAngle) >= 0.05) {
      setSelectedWordId(null);
      setShowOverlay(false);
    }
  }, [activeItem, updateItem]);

  const handleToggleContrast = useCallback(() => {
    if (!activeItem) return;
    const nextValue = !activeItem.enhanceContrast;
    setDefaultEnhanceContrast(nextValue);
    updateItem(activeItem.id, (item) => ({ ...item, enhanceContrast: nextValue }));
  }, [activeItem, updateItem]);

  const handleToggleInvert = useCallback(() => {
    if (!activeItem) return;
    updateItem(activeItem.id, (item) => ({
      ...item,
      invertColors: !item.invertColors,
      autoInverted: false,
    }));
  }, [activeItem, updateItem]);

  const handleCropChange = useCallback(
    (nextCrop: CropRect | null) => {
      if (!activeItem) return;
      updateItem(activeItem.id, (item) => ({
        ...item,
        crop: nextCrop,
        // Clear stale overlay boxes when changing crop so highlights never misalign
        words: [],
      }));
      setSelectedWordId(null);
      setShowOverlay(false);
    },
    [activeItem, updateItem],
  );

  const handleWordClick = useCallback(
    (word: WordBox) => {
      setSelectedWordId(word.id);
      if (!activeItem || !activeItem.text) return;
      const range = findWordRangeInText(activeItem.text, word, activeItem.words);
      if (range) {
        setJumpRequest({ start: range.start, end: range.end, nonce: Date.now() });
      }
    },
    [activeItem],
  );

  const runSingleExtraction = useCallback(
    async (item: BatchItem, langs: string[], mode: OcrLayoutMode): Promise<boolean> => {
      updateItem(item.id, (curr) => ({
        ...curr,
        status: 'running',
        errorMessage: null,
        textBeforeUndo: null,
        undoLabel: null,
        autoInverted: false,
        progress: { status: 'preparing', stageLabel: 'Preparing & optimizing image', percent: 5 },
      }));

      try {
        const result = await ocrEngine.recognize(
          item.image,
          langs,
          {
            rotation: item.rotation,
            skewAngle: item.skewAngle,
            enhanceContrast: item.enhanceContrast,
            invertColors: item.invertColors,
            brightness: item.brightness,
            threshold: item.threshold,
            crop: item.crop,
          },
          mode,
          (nextProgress) => {
            updateItem(item.id, (curr) => ({
              ...curr,
              progress: nextProgress,
            }));
          },
        );

        updateItem(item.id, (curr) => ({
          ...curr,
          status: 'success',
          progress: { status: 'success', stageLabel: 'Extraction complete', percent: 100 },
          text: result.text,
          confidence: result.confidence,
          durationMs: result.durationMs,
          words: result.words,
          languageCombo: result.language,
          autoInverted: result.autoInverted,
          errorMessage: null,
        }));

        if (result.text.trim().length > 0) {
          const resultMetrics = computeTextMetrics(result.text);
          const entry: HistoryEntry = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            fileName: item.image.name,
            language: result.language,
            text: result.text,
            confidence: result.confidence,
            createdAt: Date.now(),
            charCount: resultMetrics.characters,
            wordCount: resultMetrics.words,
          };
          setHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY_ITEMS));
        }

        return true;
      } catch (error) {
        if (error instanceof OcrCancelledError) {
          updateItem(item.id, (curr) => ({
            ...curr,
            status: 'idle',
            progress: IDLE_PROGRESS,
          }));
          return false;
        }

        const msg =
          error instanceof Error
            ? error.message
            : 'An unexpected error occurred during text extraction.';

        updateItem(item.id, (curr) => ({
          ...curr,
          status: 'error',
          progress: { status: 'error', stageLabel: 'Extraction failed', percent: 0 },
          errorMessage: msg,
        }));
        return true;
      }
    },
    [updateItem],
  );

  const handleExtractActive = useCallback(async () => {
    if (!activeItem || isAnyRunning) return;
    setGlobalError(null);
    setCopyError(null);
    setCropMode(false);
    await runSingleExtraction(activeItem, selectedLanguages, layoutMode);
  }, [activeItem, isAnyRunning, layoutMode, runSingleExtraction, selectedLanguages]);

  const handleExtractAll = useCallback(async () => {
    if (isAnyRunning || itemsRef.current.length === 0) return;

    setGlobalError(null);
    setCopyError(null);
    setCropMode(false);
    batchCancelRef.current = false;
    setIsBatchRunning(true);

    const targets = itemsRef.current.filter(
      (item) => item.status === 'idle' || item.status === 'error' || item.status === 'queued',
    );
    const idsToRun = new Set(targets.map((t) => t.id));

    setItems((prev) =>
      prev.map((item) =>
        idsToRun.has(item.id)
          ? { ...item, status: 'queued', errorMessage: null }
          : item,
      ),
    );

    try {
      for (const target of targets) {
        if (batchCancelRef.current) break;
        const latest = itemsRef.current.find((i) => i.id === target.id);
        if (!latest) continue;
        setActiveId(latest.id);
        const keepGoing = await runSingleExtraction(latest, selectedLanguages, layoutMode);
        if (!keepGoing) break;
      }
    } finally {
      // Reset any unstarted queued items back to idle if cancelled
      setItems((prev) =>
        prev.map((item) =>
          item.status === 'queued'
            ? { ...item, status: 'idle', progress: IDLE_PROGRESS }
            : item,
        ),
      );
      setIsBatchRunning(false);
    }
  }, [isAnyRunning, layoutMode, runSingleExtraction, selectedLanguages]);

  const handleCancel = useCallback(() => {
    batchCancelRef.current = true;
    void ocrEngine.cancel();
    setIsBatchRunning(false);
    setItems((prev) =>
      prev.map((item) =>
        item.status === 'running' || item.status === 'queued'
          ? { ...item, status: 'idle', progress: IDLE_PROGRESS }
          : item,
      ),
    );
  }, []);

  const handleCopy = useCallback(async () => {
    if (!displayText) return;
    setCopyError(null);
    const result = await copyToClipboard(displayText);

    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }

    if (result.ok) {
      setCopyState('copied');
      copyTimerRef.current = window.setTimeout(() => {
        setCopyState('idle');
      }, 2000);
    } else {
      setCopyState('error');
      setCopyError(result.error ?? 'Could not copy text to clipboard.');
    }
  }, [displayText]);

  const buildPayloadFromItem = (item: BatchItem): ExportItemPayload => ({
    fileName: item.image.name,
    language: item.languageCombo ?? selectedLanguages.join('+'),
    confidence: item.confidence,
    durationMs: item.durationMs,
    text: item.text,
    crop: item.crop,
    words: item.words,
  });

  const handleExportCurrent = useCallback(
    (format: ExportFormat) => {
      if (!displayText) return;
      const payload: ExportItemPayload = activeItem
        ? buildPayloadFromItem(activeItem)
        : {
            fileName: 'extracted-text.txt',
            language: selectedLanguages.join('+'),
            confidence: displayConfidence,
            durationMs: null,
            text: displayText,
            crop: null,
            words: [],
          };
      downloadExport(format, [payload]);
    },
    [activeItem, displayConfidence, displayText, selectedLanguages],
  );

  const handleExportBatch = useCallback(
    (format: ExportFormat) => {
      const completed = itemsRef.current.filter(
        (item) => item.status === 'success' && item.text.trim().length > 0,
      );
      if (completed.length === 0) return;
      downloadExport(
        format,
        completed.map(buildPayloadFromItem),
        'ocr-batch',
      );
    },
    [selectedLanguages],
  );

  const handleTextChange = useCallback(
    (nextText: string) => {
      if (activeItem) {
        updateItem(activeItem.id, (item) => ({
          ...item,
          text: nextText,
          textBeforeUndo: null,
          undoLabel: null,
        }));
      } else {
        setStandaloneText(nextText);
        setStandaloneUndo(null);
      }
    },
    [activeItem, updateItem],
  );

  const handleApplyBulkEdit = useCallback(
    (nextText: string, label: string) => {
      if (activeItem) {
        updateItem(activeItem.id, (item) => ({
          ...item,
          textBeforeUndo: item.text,
          undoLabel: label,
          text: nextText,
        }));
      } else {
        setStandaloneUndo({ text: standaloneText, label });
        setStandaloneText(nextText);
      }
    },
    [activeItem, standaloneText, updateItem],
  );

  const handleUndo = useCallback(() => {
    if (activeItem && activeItem.textBeforeUndo !== null) {
      updateItem(activeItem.id, (item) => ({
        ...item,
        text: item.textBeforeUndo ?? item.text,
        textBeforeUndo: null,
        undoLabel: null,
      }));
    } else if (standaloneUndo) {
      setStandaloneText(standaloneUndo.text);
      setStandaloneUndo(null);
    }
  }, [activeItem, standaloneUndo, updateItem]);

  const handleCleanLineBreaks = useCallback(() => {
    if (!displayText) return;
    const cleaned = cleanOcrLineBreaks(displayText);
    if (cleaned === displayText) return;
    handleApplyBulkEdit(cleaned, 'Undo Clean');
  }, [displayText, handleApplyBulkEdit]);

  const handleClearText = useCallback(() => {
    if (activeItem) {
      updateItem(activeItem.id, (item) => ({
        ...item,
        text: '',
        textBeforeUndo: null,
        undoLabel: null,
        words: [],
        confidence: null,
        durationMs: null,
        autoInverted: false,
        progress: IDLE_PROGRESS,
        status: 'idle',
      }));
      setShowOverlay(false);
    } else {
      setStandaloneText('');
      setStandaloneConfidence(null);
      setStandaloneUndo(null);
    }
  }, [activeItem, updateItem]);

  const handleRestoreHistory = useCallback((entry: HistoryEntry) => {
    const codes = normalizeLanguageCodes(entry.language.split('+'));
    setSelectedLanguages(codes);
    setActiveId(null);
    setStandaloneText(entry.text);
    setStandaloneConfidence(entry.confidence);
    setStandaloneUndo(null);
    setGlobalError(null);
    setCropMode(false);
    setShowOverlay(false);
  }, []);

  const handleDeleteHistory = useCallback((id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  // Global clipboard image paste support
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      if (isAnyRunning) return;
      const clipboardItems = event.clipboardData?.items;
      if (!clipboardItems) return;

      const imageFiles: File[] = [];
      for (const item of Array.from(clipboardItems)) {
        if (item.type.startsWith('image/')) {
          const pasted = item.getAsFile();
          if (pasted) imageFiles.push(pasted);
        }
      }

      if (imageFiles.length > 0) {
        event.preventDefault();
        void handleLoadFiles(imageFiles);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleLoadFiles, isAnyRunning]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;

      if (mod && event.key === 'Enter') {
        if (activeItem && !isAnyRunning) {
          event.preventDefault();
          void handleExtractActive();
        }
        return;
      }

      if (mod && event.key.toLowerCase() === 'f' && !event.shiftKey) {
        if (displayText && !isAnyRunning) {
          event.preventDefault();
          setFindOpen(true);
        }
        return;
      }

      if (mod && event.shiftKey && event.key.toLowerCase() === 'c') {
        if (displayText && !isAnyRunning) {
          event.preventDefault();
          void handleCopy();
        }
        return;
      }

      if (mod && event.key.toLowerCase() === 'o') {
        event.preventDefault();
        handleTriggerUpload();
        return;
      }

      if (event.key === 'Escape') {
        if (isAnyRunning) {
          event.preventDefault();
          handleCancel();
        } else if (cropMode) {
          event.preventDefault();
          setCropMode(false);
        } else if (findOpen) {
          event.preventDefault();
          setFindOpen(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeItem,
    cropMode,
    displayText,
    findOpen,
    handleCancel,
    handleCopy,
    handleExtractActive,
    handleTriggerUpload,
    isAnyRunning,
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7FA] text-navy transition-colors duration-150 dark:bg-navy-deep dark:text-slate-100">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ACCEPTED_FILE_EXTENSIONS}
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="Upload one or more image files"
      />

      <TopBar
        historyCount={history.length}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onTriggerUpload={handleTriggerUpload}
      />

      <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-navy sm:text-2xl dark:text-slate-100">
            Extract editable text from any image
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Runs locally in your browser · Crop, combine languages, verify confidence, and export
          </p>
        </div>

        <BatchQueueBar
          items={items}
          activeId={activeId}
          isBatchRunning={isBatchRunning}
          isAnyRunning={isAnyRunning}
          onSelectItem={handleSelectItem}
          onRemoveItem={handleRemoveItem}
          onAddMore={handleTriggerUpload}
          onExtractAll={() => void handleExtractAll()}
          onCancelBatch={handleCancel}
          onClearAll={handleClearQueue}
        />

        <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-2 lg:items-stretch">
          <ImageWorkspace
            image={activeItem?.image ?? null}
            rotation={activeItem?.rotation ?? 0}
            skewAngle={activeItem?.skewAngle ?? 0}
            enhanceContrast={activeItem?.enhanceContrast ?? defaultEnhanceContrast}
            invertColors={activeItem?.invertColors ?? false}
            brightness={activeItem?.brightness ?? 0}
            threshold={activeItem?.threshold ?? 0}
            crop={activeItem?.crop ?? null}
            cropMode={cropMode}
            words={displayWords}
            selectedWordId={selectedWordId}
            showOverlay={showOverlay}
            overlayLowOnly={overlayLowOnly}
            isBusy={isAnyRunning}
            isDetectingSkew={isDetectingSkew}
            onSelectFiles={(files) => void handleLoadFiles(files)}
            onTriggerUpload={handleTriggerUpload}
            onOpenCamera={() => setCameraOpen(true)}
            onOpenUrl={() => setUrlOpen(true)}
            onClearImage={() => activeItem && handleRemoveItem(activeItem.id)}
            onRotateLeft={handleRotateLeft}
            onRotateRight={handleRotateRight}
            onSkewChange={handleSkewChange}
            onAutoDeskew={() => void handleAutoDeskew()}
            onBrightnessChange={handleBrightnessChange}
            onThresholdChange={handleThresholdChange}
            onResetAdjustments={handleResetAdjustments}
            onToggleContrast={handleToggleContrast}
            onToggleInvert={handleToggleInvert}
            onCropChange={handleCropChange}
            onToggleCropMode={() => {
              setShowOverlay(false);
              setCropMode((prev) => !prev);
            }}
            onToggleOverlay={() => setShowOverlay((prev) => !prev)}
            onToggleOverlayFilter={() => setOverlayLowOnly((prev) => !prev)}
            onWordClick={handleWordClick}
          />

          <OutputWorkbench
            selectedLanguages={selectedLanguages}
            layoutMode={layoutMode}
            autoInverted={activeItem?.autoInverted ?? false}
            text={displayText}
            metrics={metrics}
            hasImage={Boolean(activeItem)}
            progress={displayProgress}
            confidence={displayConfidence}
            durationMs={displayDurationMs}
            lowConfidenceWordCount={lowConfidenceWordCount}
            showOverlay={showOverlay}
            errorMessage={displayError}
            copyState={copyState}
            copyError={copyError}
            undoLabel={displayUndoLabel}
            completedBatchCount={completedBatchCount}
            findOpen={findOpen}
            jumpRequest={jumpRequest}
            onToggleFind={setFindOpen}
            onLanguagesChange={setSelectedLanguages}
            onLayoutModeChange={setLayoutMode}
            onTextChange={handleTextChange}
            onApplyBulkEdit={handleApplyBulkEdit}
            onUndo={handleUndo}
            onExtract={() => void handleExtractActive()}
            onCancel={handleCancel}
            onCopy={() => void handleCopy()}
            onExportCurrent={handleExportCurrent}
            onExportBatch={handleExportBatch}
            onCleanLineBreaks={handleCleanLineBreaks}
            onClearText={handleClearText}
            onShowOverlays={() => {
              setCropMode(false);
              setOverlayLowOnly(true);
              setShowOverlay(true);
            }}
            onDismissError={() => {
              setGlobalError(null);
              setCopyError(null);
              if (activeItem?.errorMessage) {
                updateItem(activeItem.id, (item) => ({ ...item, errorMessage: null }));
              }
            }}
          />
        </div>
      </main>

      <HistoryDrawer
        isOpen={historyOpen}
        entries={history}
        onClose={() => setHistoryOpen(false)}
        onRestore={handleRestoreHistory}
        onDelete={handleDeleteHistory}
        onClearAll={handleClearHistory}
      />

      <ShortcutModal
        isOpen={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      <CameraCaptureModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => void handleLoadFiles([file])}
      />

      <UrlImportModal
        isOpen={urlOpen}
        onClose={() => setUrlOpen(false)}
        onImport={(file) => void handleLoadFiles([file])}
      />

      <OfflineBanner />

      <Footer
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
    </div>
  );
}

export default App;
