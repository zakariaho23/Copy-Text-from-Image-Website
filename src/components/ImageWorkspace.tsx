import { useEffect, useRef, useState } from 'react';
import type { DragEvent, PointerEvent as ReactPointerEvent } from 'react';
import {
  Contrast,
  Crop,
  Eye,
  EyeOff,
  ImagePlus,
  Maximize2,
  Minimize2,
  RotateCcw,
  RotateCw,
  SunMoon,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { LOW_CONFIDENCE_THRESHOLD, MEDIUM_CONFIDENCE_THRESHOLD } from '../config/ocr';
import type { CropRect, LoadedImage, RotationDegrees, WordBox } from '../types/ocr';
import { clampCropRect, renderRotatedPreviewUrl } from '../services/imageProcessor';
import { formatBytes } from '../services/textUtils';

type DragMode =
  | { type: 'create'; startX: number; startY: number }
  | { type: 'move'; startX: number; startY: number; initial: CropRect }
  | {
      type: 'resize';
      corner: 'nw' | 'ne' | 'sw' | 'se';
      startX: number;
      startY: number;
      initial: CropRect;
    };

interface ImageWorkspaceProps {
  image: LoadedImage | null;
  rotation: RotationDegrees;
  enhanceContrast: boolean;
  invertColors: boolean;
  crop: CropRect | null;
  cropMode: boolean;
  words: WordBox[];
  showOverlay: boolean;
  overlayLowOnly: boolean;
  isBusy: boolean;
  onSelectFiles: (files: File[]) => void;
  onTriggerUpload: () => void;
  onClearImage: () => void;
  onRotateLeft: () => void;
  onRotateRight: () => void;
  onToggleContrast: () => void;
  onToggleInvert: () => void;
  onCropChange: (nextCrop: CropRect | null) => void;
  onToggleCropMode: () => void;
  onToggleOverlay: () => void;
  onToggleOverlayFilter: () => void;
}

export function ImageWorkspace({
  image,
  rotation,
  enhanceContrast,
  invertColors,
  crop,
  cropMode,
  words,
  showOverlay,
  overlayLowOnly,
  isBusy,
  onSelectFiles,
  onTriggerUpload,
  onClearImage,
  onRotateLeft,
  onRotateRight,
  onToggleContrast,
  onToggleInvert,
  onCropChange,
  onToggleCropMode,
  onToggleOverlay,
  onToggleOverlayFilter,
}: ImageWorkspaceProps) {
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [preview, setPreview] = useState<{
    url: string;
    width: number;
    height: number;
  } | null>(null);
  const [hoveredWord, setHoveredWord] = useState<WordBox | null>(null);
  const [dragMode, setDragMode] = useState<DragMode | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);

  // Render an actually-rotated preview URL so crop and SVG word boxes align without CSS matrix drift
  useEffect(() => {
    if (!image) {
      setPreview(null);
      return;
    }

    let cancelled = false;
    let generatedUrl: string | null = null;

    if (rotation === 0) {
      setPreview({
        url: image.objectUrl,
        width: image.width,
        height: image.height,
      });
      return;
    }

    void renderRotatedPreviewUrl(image, rotation).then((result) => {
      if (cancelled) {
        if (result.isGenerated) URL.revokeObjectURL(result.url);
        return;
      }
      if (result.isGenerated) {
        generatedUrl = result.url;
      }
      setPreview({
        url: result.url,
        width: result.width,
        height: result.height,
      });
    });

    return () => {
      cancelled = true;
      if (generatedUrl) {
        URL.revokeObjectURL(generatedUrl);
      }
    };
  }, [image, rotation]);

  useEffect(() => {
    setHoveredWord(null);
  }, [image?.id, rotation, showOverlay, overlayLowOnly]);

  const getNormalizedPoint = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handleStagePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!cropMode || isBusy || event.button !== 0) return;
    const pt = getNormalizedPoint(event.clientX, event.clientY);
    if (!pt) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
    setDragMode({ type: 'create', startX: pt.x, startY: pt.y });
  };

  const handleCropBodyPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!cropMode || !crop || isBusy || event.button !== 0) return;
    const pt = getNormalizedPoint(event.clientX, event.clientY);
    if (!pt) return;

    event.stopPropagation();
    event.preventDefault();
    stageRef.current?.setPointerCapture(event.pointerId);
    setDragMode({ type: 'move', startX: pt.x, startY: pt.y, initial: crop });
  };

  const handleResizePointerDown = (
    corner: 'nw' | 'ne' | 'sw' | 'se',
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (!cropMode || !crop || isBusy || event.button !== 0) return;
    const pt = getNormalizedPoint(event.clientX, event.clientY);
    if (!pt) return;

    event.stopPropagation();
    event.preventDefault();
    stageRef.current?.setPointerCapture(event.pointerId);
    setDragMode({ type: 'resize', corner, startX: pt.x, startY: pt.y, initial: crop });
  };

  const handleStagePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragMode) return;
    const pt = getNormalizedPoint(event.clientX, event.clientY);
    if (!pt) return;

    if (dragMode.type === 'create') {
      const x = Math.min(dragMode.startX, pt.x);
      const y = Math.min(dragMode.startY, pt.y);
      const width = Math.abs(pt.x - dragMode.startX);
      const height = Math.abs(pt.y - dragMode.startY);
      if (width > 0.015 && height > 0.015) {
        onCropChange(clampCropRect({ x, y, width, height }));
      }
      return;
    }

    if (dragMode.type === 'move') {
      const dx = pt.x - dragMode.startX;
      const dy = pt.y - dragMode.startY;
      const nextX = Math.max(0, Math.min(1 - dragMode.initial.width, dragMode.initial.x + dx));
      const nextY = Math.max(0, Math.min(1 - dragMode.initial.height, dragMode.initial.y + dy));
      onCropChange({
        x: nextX,
        y: nextY,
        width: dragMode.initial.width,
        height: dragMode.initial.height,
      });
      return;
    }

    const { initial, corner } = dragMode;
    let x0 = initial.x;
    let y0 = initial.y;
    let x1 = initial.x + initial.width;
    let y1 = initial.y + initial.height;
    const minSize = 0.03;

    if (corner === 'nw' || corner === 'sw') {
      x0 = Math.max(0, Math.min(x1 - minSize, pt.x));
    }
    if (corner === 'ne' || corner === 'se') {
      x1 = Math.min(1, Math.max(x0 + minSize, pt.x));
    }
    if (corner === 'nw' || corner === 'ne') {
      y0 = Math.max(0, Math.min(y1 - minSize, pt.y));
    }
    if (corner === 'sw' || corner === 'se') {
      y1 = Math.min(1, Math.max(y0 + minSize, pt.y));
    }

    onCropChange({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 });
  };

  const handleStagePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragMode) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragMode(null);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isDraggingFile) setIsDraggingFile(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setIsDraggingFile(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDraggingFile(false);

    const droppedFiles = Array.from(event.dataTransfer.files ?? []);
    if (droppedFiles.length > 0) {
      setZoomed(false);
      onSelectFiles(droppedFiles);
    }
  };

  const visibleWords = showOverlay
    ? overlayLowOnly
      ? words.filter((w) => w.confidence < LOW_CONFIDENCE_THRESHOLD)
      : words
    : [];

  const lowConfidenceCount = words.filter(
    (w) => w.confidence < LOW_CONFIDENCE_THRESHOLD,
  ).length;

  const cropPixelDims =
    crop && preview
      ? {
          w: Math.max(1, Math.round(crop.width * preview.width)),
          h: Math.max(1, Math.round(crop.height * preview.height)),
        }
      : null;

  return (
    <section
      aria-label="Source image"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex min-h-[420px] flex-col rounded-xl border bg-white transition-colors duration-150 lg:min-h-[600px] dark:bg-navy-surface ${
        isDraggingFile
          ? 'border-brand bg-brand-soft/50 dark:border-brand dark:bg-orange-950/20'
          : 'border-slate-200 dark:border-navy-muted'
      }`}
    >
      {/* Pane Header */}
      <div className="flex h-12 items-center justify-between gap-3 border-b border-slate-200 px-4 dark:border-navy-muted">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="text-sm font-semibold text-navy whitespace-nowrap shrink-0 dark:text-slate-100">
            Source Image
          </h2>
          {image && (
            <div className="hidden min-w-0 items-center gap-2 text-xs text-slate-500 sm:flex dark:text-slate-400">
              <span aria-hidden="true">·</span>
              <span className="truncate font-medium text-slate-700 dark:text-slate-200" title={image.name}>
                {image.name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                {preview?.width ?? image.width}×{preview?.height ?? image.height}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                {formatBytes(image.size)}
              </span>
            </div>
          )}
        </div>

        {image && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onTriggerUpload}
              disabled={isBusy}
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-navy disabled:pointer-events-none disabled:opacity-45 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add / Replace</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setZoomed(false);
                onClearImage();
              }}
              disabled={isBusy}
              aria-label="Remove current image"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors duration-150 hover:bg-red-50 hover:text-red-600 disabled:pointer-events-none disabled:opacity-45 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Main Canvas Area */}
      {!image || !preview ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <button
            type="button"
            onClick={onTriggerUpload}
            className={`group flex w-full max-w-md flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 transition-colors duration-150 ${
              isDraggingFile
                ? 'border-brand bg-brand-soft dark:border-brand-bright dark:bg-orange-950/30'
                : 'border-slate-300 bg-[#F6F7FA] hover:border-brand/70 hover:bg-brand-soft/40 dark:border-navy-muted dark:bg-slate-800/40 dark:hover:border-brand dark:hover:bg-orange-950/20'
            }`}
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors duration-150 group-hover:border-brand-border group-hover:text-brand dark:border-navy-muted dark:bg-navy-surface dark:text-slate-300 dark:group-hover:border-brand/60 dark:group-hover:text-brand-bright">
              <ImagePlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="font-display text-base font-semibold text-navy dark:text-slate-100">
              {isDraggingFile ? 'Drop images to load' : 'Drop images or click to browse'}
            </p>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              Upload one or multiple images, or paste with{' '}
              <kbd className="font-mono text-xs font-medium text-slate-800 dark:text-slate-100">
                Ctrl+V
              </kbd>
            </p>
            <p className="mt-5 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              PNG · JPG · WebP · BMP · GIF · Max 25 MB each
            </p>
          </button>
        </div>
      ) : (
        <>
          {/* Overlay / Crop Contextual Bar */}
          {(cropMode || (showOverlay && words.length > 0)) && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#F6F7FA] px-4 py-2 text-xs dark:border-navy-muted dark:bg-navy-deep/60">
              {cropMode ? (
                <>
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <Crop className="h-3.5 w-3.5 text-brand dark:text-brand-bright" aria-hidden="true" />
                    <span>
                      {cropPixelDims
                        ? `Crop selected: ${cropPixelDims.w}×${cropPixelDims.h} px`
                        : 'Drag across the image to select a text region'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {crop && (
                      <button
                        type="button"
                        onClick={() => onCropChange(null)}
                        className="font-medium text-slate-600 hover:text-navy dark:text-slate-300 dark:hover:text-white"
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onToggleCropMode}
                      className="rounded-md bg-brand px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-hover"
                    >
                      Done
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-2.5 w-2.5 rounded-xs border border-red-500 bg-red-500/20" aria-hidden="true" />
                      <span>
                        Low (&lt;{LOW_CONFIDENCE_THRESHOLD}%){' '}
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {lowConfidenceCount}
                        </span>
                      </span>
                    </span>
                    {!overlayLowOnly && (
                      <>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="inline-block h-2.5 w-2.5 rounded-xs border border-amber-500 bg-amber-500/20" aria-hidden="true" />
                          <span>Medium</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="inline-block h-2.5 w-2.5 rounded-xs border border-emerald-500 bg-emerald-500/15" aria-hidden="true" />
                          <span>High (≥{MEDIUM_CONFIDENCE_THRESHOLD}%)</span>
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-0.5 dark:border-navy-muted dark:bg-navy-surface">
                    <button
                      type="button"
                      onClick={() => {
                        if (!overlayLowOnly) onToggleOverlayFilter();
                      }}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        overlayLowOnly
                          ? 'bg-navy text-white dark:bg-slate-100 dark:text-navy'
                          : 'text-slate-600 hover:text-navy dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      Flagged Only
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (overlayLowOnly) onToggleOverlayFilter();
                      }}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        !overlayLowOnly
                          ? 'bg-navy text-white dark:bg-slate-100 dark:text-navy'
                          : 'text-slate-600 hover:text-navy dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      All Words
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Image Stage */}
          <div
            className={`relative flex flex-1 items-center justify-center bg-[#F1F5F9]/80 p-4 sm:p-6 dark:bg-navy-deep/90 ${
              zoomed ? 'overflow-auto' : 'overflow-hidden'
            }`}
          >
            <div
              ref={stageRef}
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerCancel={handleStagePointerUp}
              className={`relative inline-block overflow-hidden rounded border border-slate-200/80 bg-white select-none leading-none dark:border-navy-muted ${
                cropMode ? 'cursor-crosshair touch-none' : ''
              }`}
            >
              <img
                src={preview.url}
                alt={`Uploaded source: ${image.name}`}
                draggable={false}
                className={`block ${
                  zoomed ? 'max-w-none' : 'h-auto w-auto max-h-[470px] max-w-full'
                }`}
                style={{
                  filter:
                    [
                      invertColors ? 'invert(100%)' : '',
                      enhanceContrast ? 'grayscale(100%) contrast(1.28)' : '',
                    ]
                      .filter(Boolean)
                      .join(' ') || 'none',
                }}
              />

              {/* Word Confidence Overlay Boxes */}
              {!cropMode && showOverlay && visibleWords.length > 0 && (
                <div className="pointer-events-none absolute inset-0">
                  {visibleWords.map((word) => {
                    const isLow = word.confidence < LOW_CONFIDENCE_THRESHOLD;
                    const isMedium =
                      word.confidence >= LOW_CONFIDENCE_THRESHOLD &&
                      word.confidence < MEDIUM_CONFIDENCE_THRESHOLD;

                    const boxStyle = isLow
                      ? 'border-red-500 bg-red-500/20 hover:bg-red-500/35'
                      : isMedium
                        ? 'border-amber-500 bg-amber-500/18 hover:bg-amber-500/30'
                        : 'border-emerald-500/70 bg-emerald-500/10 hover:bg-emerald-500/25';

                    return (
                      <div
                        key={word.id}
                        role="img"
                        aria-label={`${word.text}: ${word.confidence}% confidence`}
                        onMouseEnter={() => setHoveredWord(word)}
                        onMouseLeave={() =>
                          setHoveredWord((curr) => (curr?.id === word.id ? null : curr))
                        }
                        onClick={() => setHoveredWord(word)}
                        className={`pointer-events-auto absolute cursor-help rounded-[2px] border transition-colors duration-100 ${boxStyle}`}
                        style={{
                          left: `${word.x * 100}%`,
                          top: `${word.y * 100}%`,
                          width: `${word.width * 100}%`,
                          height: `${word.height * 100}%`,
                        }}
                      />
                    );
                  })}
                </div>
              )}

              {/* Saved Crop Frame (subtle preview when NOT actively editing crop) */}
              {!cropMode && crop && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute border border-dashed border-brand bg-brand/5"
                  style={{
                    left: `${crop.x * 100}%`,
                    top: `${crop.y * 100}%`,
                    width: `${crop.width * 100}%`,
                    height: `${crop.height * 100}%`,
                    boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.28)',
                  }}
                />
              )}

              {/* Interactive Crop Box */}
              {cropMode && crop && (
                <div
                  onPointerDown={handleCropBodyPointerDown}
                  className="absolute cursor-move border-2 border-brand bg-transparent"
                  style={{
                    left: `${crop.x * 100}%`,
                    top: `${crop.y * 100}%`,
                    width: `${crop.width * 100}%`,
                    height: `${crop.height * 100}%`,
                    boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.45)',
                  }}
                >
                  {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
                    const posClass =
                      corner === 'nw'
                        ? '-left-1.5 -top-1.5 cursor-nwse-resize'
                        : corner === 'ne'
                          ? '-right-1.5 -top-1.5 cursor-nesw-resize'
                          : corner === 'sw'
                            ? '-left-1.5 -bottom-1.5 cursor-nesw-resize'
                            : '-right-1.5 -bottom-1.5 cursor-nwse-resize';

                    return (
                      <div
                        key={corner}
                        onPointerDown={(e) => handleResizePointerDown(corner, e)}
                        className={`absolute h-3 w-3 rounded-xs border border-brand bg-white shadow-xs ${posClass}`}
                      />
                    );
                  })}
                </div>
              )}
            </div>

            {/* Hovered Word Confidence Readout */}
            {!cropMode && showOverlay && hoveredWord && (
              <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-xs shadow-md backdrop-blur-xs dark:border-navy-muted dark:bg-navy-surface/95">
                <span className="font-medium text-navy dark:text-slate-100">
                  “{hoveredWord.text}”
                </span>
                <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span
                  className={`font-mono font-medium tabular-nums ${
                    hoveredWord.confidence < LOW_CONFIDENCE_THRESHOLD
                      ? 'text-red-600 dark:text-red-400'
                      : hoveredWord.confidence < MEDIUM_CONFIDENCE_THRESHOLD
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {hoveredWord.confidence}% confidence
                </span>
              </div>
            )}

            {isDraggingFile && (
              <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-lg border-2 border-dashed border-brand bg-white/90 dark:bg-navy-surface/90">
                <span className="font-display text-sm font-semibold text-brand dark:text-brand-bright">
                  Drop to add images to queue
                </span>
              </div>
            )}
          </div>

          {/* Mobile file metadata */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-2 text-xs text-slate-500 sm:hidden dark:border-navy-muted dark:text-slate-400">
            <span className="truncate font-medium text-slate-700 dark:text-slate-200">
              {image.name}
            </span>
            <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
              {preview.width}×{preview.height} · {formatBytes(image.size)}
            </span>
          </div>

          {/* Pre-OCR & Review Controls Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-2.5 dark:border-navy-muted">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={onRotateLeft}
                disabled={isBusy}
                title="Rotate 90° counter-clockwise"
                className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-45 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <span>Rotate L</span>
              </button>
              <button
                type="button"
                onClick={onRotateRight}
                disabled={isBusy}
                title="Rotate 90° clockwise"
                className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-45 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCw className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <span>Rotate R</span>
              </button>

              <button
                type="button"
                onClick={onToggleCropMode}
                disabled={isBusy}
                title="Crop region before running OCR"
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-45 whitespace-nowrap shrink-0 ${
                  cropMode || crop
                    ? 'border-brand-border bg-brand-soft text-brand dark:border-brand/50 dark:bg-orange-950/50 dark:text-orange-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-navy-muted dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                <Crop className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{cropMode ? 'Cropping' : crop ? 'Crop Set' : 'Crop'}</span>
              </button>
              {crop && !cropMode && !isBusy && (
                <button
                  type="button"
                  onClick={() => onCropChange(null)}
                  aria-label="Clear crop region"
                  title="Clear crop"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {words.length > 0 && (
                <button
                  type="button"
                  onClick={onToggleOverlay}
                  disabled={cropMode}
                  title="Toggle word confidence overlay boxes"
                  className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-45 whitespace-nowrap shrink-0 ${
                    showOverlay
                      ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-navy-muted dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {showOverlay ? (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Overlays</span>
                </button>
              )}

              <button
                type="button"
                role="switch"
                aria-checked={enhanceContrast}
                onClick={onToggleContrast}
                disabled={isBusy}
                title="Histogram contrast stretch and mild sharpening for faint scans or blurry photos"
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-45 whitespace-nowrap shrink-0 ${
                  enhanceContrast
                    ? 'border-brand-border bg-brand-soft text-brand dark:border-brand/50 dark:bg-orange-950/50 dark:text-orange-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-navy-muted dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                <Contrast className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Contrast</span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={invertColors}
                onClick={onToggleInvert}
                disabled={isBusy}
                title="Invert colors for white text on dark backgrounds (dark-mode screenshots auto-invert automatically)"
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-45 whitespace-nowrap shrink-0 ${
                  invertColors
                    ? 'border-brand-border bg-brand-soft text-brand dark:border-brand/50 dark:bg-orange-950/50 dark:text-orange-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-navy-muted dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                <SunMoon className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Invert</span>
              </button>

              <button
                type="button"
                onClick={() => setZoomed((prev) => !prev)}
                aria-label={zoomed ? 'Fit image to frame' : 'Inspect image at full size'}
                title={zoomed ? 'Fit to frame' : 'Inspect full size'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors duration-150 hover:bg-slate-50 hover:text-navy dark:border-navy-muted dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
              >
                {zoomed ? (
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
