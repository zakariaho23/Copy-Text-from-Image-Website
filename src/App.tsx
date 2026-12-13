import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { ACCEPTED_FILE_EXTENSIONS, MAX_HISTORY_ITEMS } from './config/ocr';
import type {
  CropRegion,
  ExtractionProgress,
  HistoryEntry,
  LoadedImage,
  RotationDegrees,
} from './types/ocr';
import { createLoadedImage, ImageValidationError } from './services/imageProcessor';
import { OcrCancelledError, ocrEngine } from './services/ocrEngine';
import { copyToClipboard } from './services/clipboard';
import {
  cleanOcrLineBreaks,
  computeTextMetrics,
  downloadTextFile,
} from './services/textUtils';
import {
  loadHistory,
  loadPreferences,
  saveHistory,
  savePreferences,
} from './services/historyStorage';
import { TopBar } from './components/TopBar';
import { ImageWorkspace } from './components/ImageWorkspace';
import { OutputWorkbench } from './components/OutputWorkbench';
import { HistoryDrawer } from './components/HistoryDrawer';
import { ShortcutModal } from './components/ShortcutModal';
import { Footer } from './components/Footer';

const IDLE_PROGRESS: ExtractionProgress = {
  status: 'idle',
  stageLabel: '',
  percent: 0,
};

export function App() {
  const initialPrefs = useMemo(() => loadPreferences(), []);

  const [language, setLanguage] = useState<string>(initialPrefs.language ?? 'eng');
  const [enhanceContrast, setEnhanceContrast] = useState<boolean>(
    initialPrefs.enhanceContrast ?? false,
  );
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [rotation, setRotation] = useState<RotationDegrees>(0);
  const [crop, setCrop] = useState<CropRegion | null>(null);
  const [isCropping, setIsCropping] = useState(false);

  const [text, setText] = useState<string>('');
  const [textBeforeClean, setTextBeforeClean] = useState<string | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [progress, setProgress] = useState<ExtractionProgress>(IDLE_PROGRESS);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [copyError, setCopyError] = useState<string | null>(null);

  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const imageRef = useRef<LoadedImage | null>(null);

  imageRef.current = image;

  const isRunning =
    progress.status === 'preparing' ||
    progress.status === 'loading' ||
    progress.status === 'recognizing';

  const metrics = useMemo(() => computeTextMetrics(text), [text]);

  // Persist lightweight user preferences
  useEffect(() => {
    savePreferences({ language, enhanceContrast });
  }, [language, enhanceContrast]);

  // Persist local extraction history
  useEffect(() => {
    saveHistory(history);
  }, [history]);

  // Cleanup active ObjectURL and Tesseract worker on unmount
  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (imageRef.current) {
        URL.revokeObjectURL(imageRef.current.objectUrl);
      }
      void ocrEngine.dispose();
    };
  }, []);

  const handleLoadFile = useCallback(async (file: File) => {
    setErrorMessage(null);
    setCopyError(null);

    try {
      const nextImage = await createLoadedImage(file);
      setImage((previous) => {
        if (previous) {
          URL.revokeObjectURL(previous.objectUrl);
        }
        return nextImage;
      });
      setRotation(0);
      setCrop(null);
      setIsCropping(false);
      setProgress(IDLE_PROGRESS);
      setConfidence(null);
      setDurationMs(null);
    } catch (error) {
      const message =
        error instanceof ImageValidationError
          ? error.message
          : 'Could not open the selected image file.';
      setErrorMessage(message);
    }
  }, []);

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    if (selected) {
      void handleLoadFile(selected);
    }
    // Reset input so selecting the same file again still triggers onChange
    event.target.value = '';
  };

  const handleTriggerUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleClearImage = useCallback(() => {
    setImage((previous) => {
      if (previous) {
        URL.revokeObjectURL(previous.objectUrl);
      }
      return null;
    });
    setRotation(0);
    setCrop(null);
    setIsCropping(false);
    setProgress(IDLE_PROGRESS);
    setErrorMessage(null);
  }, []);

  const handleRotateLeft = useCallback(() => {
    setRotation((prev) => (((prev - 90) % 360 + 360) % 360) as RotationDegrees);
    setCrop(null);
    setIsCropping(false);
  }, []);

  const handleRotateRight = useCallback(() => {
    setRotation((prev) => ((prev + 90) % 360) as RotationDegrees);
    setCrop(null);
    setIsCropping(false);
  }, []);

  const handleStartCrop = useCallback(() => {
    setCrop((prev) => prev ?? { x: 0.08, y: 0.08, width: 0.84, height: 0.84 });
    setIsCropping(true);
  }, []);

  const handleFinishCrop = useCallback(() => {
    setIsCropping(false);
  }, []);

  const handleResetCrop = useCallback(() => {
    setCrop(null);
    setIsCropping(false);
  }, []);

  const handleExtract = useCallback(async () => {
    if (!image || isRunning) return;

    setIsCropping(false);
    setErrorMessage(null);
    setCopyError(null);
    setTextBeforeClean(null);
    setConfidence(null);
    setDurationMs(null);

    try {
      const result = await ocrEngine.recognize(
        image,
        language,
        { rotation, enhanceContrast, crop },
        (nextProgress) => setProgress(nextProgress),
      );

      setText(result.text);
      setConfidence(result.confidence);
      setDurationMs(result.durationMs);

      if (result.text.trim().length > 0) {
        const resultMetrics = computeTextMetrics(result.text);
        const entry: HistoryEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          fileName: image.name,
          language: result.language,
          text: result.text,
          confidence: result.confidence,
          createdAt: Date.now(),
          charCount: resultMetrics.characters,
          wordCount: resultMetrics.words,
        };

        setHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY_ITEMS));
      }
    } catch (error) {
      if (error instanceof OcrCancelledError) {
        setProgress(IDLE_PROGRESS);
        return;
      }

      setProgress({
        status: 'error',
        stageLabel: 'Extraction failed',
        percent: 0,
      });
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred during text extraction.',
      );
    }
  }, [crop, enhanceContrast, image, isRunning, language, rotation]);

  const handleCancel = useCallback(() => {
    void ocrEngine.cancel();
    setProgress(IDLE_PROGRESS);
  }, []);

  const handleCopy = useCallback(async () => {
    if (!text) return;

    setCopyError(null);
    const result = await copyToClipboard(text);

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
  }, [text]);

  const handleDownload = useCallback(() => {
    if (!text) return;
    downloadTextFile(text, image?.name);
  }, [image?.name, text]);

  const handleCleanLineBreaks = useCallback(() => {
    if (!text) return;
    const cleaned = cleanOcrLineBreaks(text);
    if (cleaned === text) return;
    setTextBeforeClean(text);
    setText(cleaned);
  }, [text]);

  const handleUndoClean = useCallback(() => {
    if (textBeforeClean === null) return;
    setText(textBeforeClean);
    setTextBeforeClean(null);
  }, [textBeforeClean]);

  const handleTextChange = useCallback((nextText: string) => {
    setText(nextText);
    setTextBeforeClean(null);
  }, []);

  const handleClearText = useCallback(() => {
    setText('');
    setTextBeforeClean(null);
    setConfidence(null);
    setDurationMs(null);
    setProgress(IDLE_PROGRESS);
  }, []);

  const handleRestoreHistory = useCallback((entry: HistoryEntry) => {
    setLanguage(entry.language);
    setText(entry.text);
    setTextBeforeClean(null);
    setConfidence(entry.confidence);
    setDurationMs(null);
    setErrorMessage(null);
    setProgress(IDLE_PROGRESS);
  }, []);

  const handleDeleteHistory = useCallback((id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  // Global clipboard image paste support (leaves normal text paste in textarea untouched)
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      if (isRunning) return;
      const items = event.clipboardData?.items;
      if (!items) return;

      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const pastedFile = item.getAsFile();
          if (pastedFile) {
            event.preventDefault();
            void handleLoadFile(pastedFile);
            return;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleLoadFile, isRunning]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;

      if (mod && event.key === 'Enter') {
        if (image && !isRunning) {
          event.preventDefault();
          void handleExtract();
        }
        return;
      }

      if (mod && event.shiftKey && event.key.toLowerCase() === 'c') {
        if (text && !isRunning) {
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

      if (event.key === 'Escape' && isRunning) {
        event.preventDefault();
        handleCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleCancel, handleCopy, handleExtract, handleTriggerUpload, image, isRunning, text]);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-slate-900">
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_FILE_EXTENSIONS}
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="Upload image file"
      />

      <TopBar
        historyCount={history.length}
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onTriggerUpload={handleTriggerUpload}
      />

      <main className="mx-auto flex w-full max-w-340 flex-1 flex-col px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <img
              src="/logo-icon.png"
              alt="CopyText icon"
              className="h-10 w-10 rounded-xl shadow-xs shrink-0 sm:h-11 sm:w-11"
            />
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight text-navy sm:text-2xl">
                Extract editable text from any image
              </h1>
              <p className="text-xs text-navy-muted sm:text-sm">
                Upload, drop, paste, or crop — instant multi-language OCR.
              </p>
            </div>
          </div>

          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-medium text-brand shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-bright" aria-hidden="true" />
            <span>Private · Runs locally in your browser</span>
          </span>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-2 lg:items-stretch">
          <ImageWorkspace
            image={image}
            rotation={rotation}
            enhanceContrast={enhanceContrast}
            crop={crop}
            isCropping={isCropping}
            isBusy={isRunning}
            onSelectFile={(file) => void handleLoadFile(file)}
            onTriggerUpload={handleTriggerUpload}
            onClearImage={handleClearImage}
            onRotateLeft={handleRotateLeft}
            onRotateRight={handleRotateRight}
            onToggleContrast={() => setEnhanceContrast((prev) => !prev)}
            onStartCrop={handleStartCrop}
            onCropChange={setCrop}
            onFinishCrop={handleFinishCrop}
            onResetCrop={handleResetCrop}
          />

          <OutputWorkbench
            language={language}
            text={text}
            metrics={metrics}
            hasImage={Boolean(image)}
            progress={progress}
            confidence={confidence}
            durationMs={durationMs}
            errorMessage={errorMessage}
            copyState={copyState}
            copyError={copyError}
            canUndoClean={textBeforeClean !== null}
            onLanguageChange={setLanguage}
            onTextChange={handleTextChange}
            onExtract={() => void handleExtract()}
            onCancel={handleCancel}
            onCopy={() => void handleCopy()}
            onDownload={handleDownload}
            onCleanLineBreaks={handleCleanLineBreaks}
            onUndoClean={handleUndoClean}
            onClearText={handleClearText}
            onDismissError={() => {
              setErrorMessage(null);
              setCopyError(null);
            }}
          />
        </div>
      </main>

      <Footer
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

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
    </div>
  );
}

export default App;
