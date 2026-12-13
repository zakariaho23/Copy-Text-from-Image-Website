import { useEffect, useState } from 'react';
import type { DragEvent } from 'react';
import {
  Check,
  Contrast,
  Crop,
  ImagePlus,
  Maximize2,
  Minimize2,
  RotateCcw,
  RotateCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CropRegion, LoadedImage, RotationDegrees } from '../types/ocr';
import { formatBytes } from '../services/textUtils';
import { isEffectiveCrop, renderPreviewObjectUrl } from '../services/imageProcessor';
import { CropOverlay } from './CropOverlay';

interface ImageWorkspaceProps {
  image: LoadedImage | null;
  rotation: RotationDegrees;
  enhanceContrast: boolean;
  crop: CropRegion | null;
  isCropping: boolean;
  isBusy: boolean;
  onSelectFile: (file: File) => void;
  onTriggerUpload: () => void;
  onClearImage: () => void;
  onRotateLeft: () => void;
  onRotateRight: () => void;
  onToggleContrast: () => void;
  onStartCrop: () => void;
  onCropChange: (next: CropRegion) => void;
  onFinishCrop: () => void;
  onResetCrop: () => void;
}

export function ImageWorkspace({
  image,
  rotation,
  enhanceContrast,
  crop,
  isCropping,
  isBusy,
  onSelectFile,
  onTriggerUpload,
  onClearImage,
  onRotateLeft,
  onRotateRight,
  onToggleContrast,
  onStartCrop,
  onCropChange,
  onFinishCrop,
  onResetCrop,
}: ImageWorkspaceProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (!image) {
      setPreviewUrl(null);
      return;
    }

    const activeCrop = isCropping ? null : crop;
    if (rotation === 0 && !isEffectiveCrop(activeCrop)) {
      setPreviewUrl(null);
      return;
    }

    void renderPreviewObjectUrl(image, rotation, activeCrop).then((url) => {
      if (!active) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      createdUrl = url;
      setPreviewUrl(url);
    });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [crop, image, isCropping, rotation]);

  const hasCrop = isEffectiveCrop(crop);

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);

    const droppedFile = event.dataTransfer.files?.[0];
    if (droppedFile) {
      setZoomed(false);
      onSelectFile(droppedFile);
    }
  };

  const displayUrl = previewUrl ?? image?.objectUrl ?? '';

  return (
    <section
      aria-label="Source image"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex min-h-75 flex-col overflow-hidden rounded-2xl border bg-white shadow-xs transition-colors duration-150 sm:min-h-105 lg:min-h-150 ${
        isDragging ? 'border-brand-bright bg-orange-50/30 ring-2 ring-orange-200' : 'border-slate-200'
      }`}
    >
      {/* Pane Header */}
      <div className="flex h-12 items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/70 px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-brand-bright shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-navy whitespace-nowrap shrink-0">
            Source Image
          </h2>
          {image && (
            <div className="hidden min-w-0 items-center gap-2 text-xs text-slate-500 sm:flex">
              <span aria-hidden="true">·</span>
              <span className="truncate font-medium text-slate-700" title={image.name}>
                {image.name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                {image.width}×{image.height}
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
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Replace</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setZoomed(false);
                onClearImage();
              }}
              disabled={isBusy}
              aria-label="Remove image"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors duration-150 hover:bg-red-50 hover:text-red-600 disabled:pointer-events-none disabled:opacity-45"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Main Canvas Area */}
      {!image ? (
        <div className="flex flex-1 flex-col items-center justify-center p-4 text-center sm:p-8">
          <button
            type="button"
            onClick={onTriggerUpload}
            className={`group flex w-full max-w-md flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-8 transition-colors duration-150 sm:px-6 sm:py-12 ${
              isDragging
                ? 'border-brand-bright bg-orange-50/70'
                : 'border-slate-300 bg-canvas hover:border-brand-bright hover:bg-orange-50/30'
            }`}
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-navy-muted shadow-2xs transition-colors duration-150 group-hover:border-orange-200 group-hover:bg-orange-50 group-hover:text-brand sm:mb-4">
              <ImagePlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="font-display text-sm font-semibold text-navy sm:text-base">
              {isDragging ? 'Drop image to load' : 'Tap to choose an image or drop it here'}
            </p>
            <p className="mt-1.5 text-xs text-navy-muted sm:text-sm">
              <span className="sm:hidden">Supports photos, screenshots, and gallery images</span>
              <span className="hidden sm:inline">
                You can also paste a screenshot anywhere with{' '}
                <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-xs font-medium text-navy">Ctrl+V</kbd>
              </span>
            </p>
            <p className="mt-4 font-mono text-[11px] text-slate-500 tabular-nums sm:mt-5 sm:text-xs">
              PNG · JPG · WebP · BMP · GIF · Max 25 MB
            </p>
          </button>
        </div>
      ) : (
        <>
          <div
            className={`relative flex flex-1 items-center justify-center bg-surface-subtle/75 p-3 sm:p-6 ${
              zoomed && !isCropping ? 'overflow-auto' : 'overflow-hidden'
            }`}
          >
            <div className="relative inline-block max-w-full">
              <img
                src={displayUrl}
                alt={`Uploaded source: ${image.name}`}
                draggable={false}
                className={`block rounded border border-slate-200/80 bg-white select-none ${
                  zoomed && !isCropping
                    ? 'max-w-none'
                    : 'max-h-85 max-w-full object-contain sm:max-h-115'
                }`}
                style={{
                  filter: enhanceContrast ? 'grayscale(100%) contrast(1.28)' : 'none',
                }}
              />

              {isCropping && crop && (
                <CropOverlay
                  crop={crop}
                  onChange={onCropChange}
                  disabled={isBusy}
                />
              )}
            </div>

            {isDragging && (
              <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-xl border-2 border-dashed border-brand-bright bg-white/90">
                <span className="font-display text-sm font-semibold text-brand">
                  Drop to replace current image
                </span>
              </div>
            )}
          </div>

          {/* Mobile file metadata */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-2 text-xs text-slate-500 sm:hidden">
            <span className="truncate font-medium text-slate-700">{image.name}</span>
            <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
              {image.width}×{image.height} · {formatBytes(image.size)}
            </span>
          </div>

          {/* Pre-OCR Controls */}
          {isCropping ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-orange-200 bg-orange-50/70 px-3 py-2.5 sm:px-4">
              <span className="text-xs font-medium text-navy">
                Drag box or handles to select text region
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onResetCrop}
                  disabled={isBusy}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-navy-muted transition-colors duration-150 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-45 sm:h-8 whitespace-nowrap shrink-0"
                >
                  <X className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={onFinishCrop}
                  disabled={isBusy}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3 text-xs font-medium text-white shadow-2xs transition-colors duration-150 hover:bg-brand-bright disabled:pointer-events-none disabled:opacity-45 sm:h-8 whitespace-nowrap shrink-0"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Apply Crop</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/40 px-3 py-2.5 sm:px-4">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={onRotateLeft}
                  disabled={isBusy}
                  title="Rotate 90° counter-clockwise"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-navy-muted transition-colors duration-150 hover:bg-slate-100 hover:text-navy disabled:pointer-events-none disabled:opacity-45 sm:h-8 sm:px-2.5 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span className="hidden sm:inline">Rotate L</span>
                </button>
                <button
                  type="button"
                  onClick={onRotateRight}
                  disabled={isBusy}
                  title="Rotate 90° clockwise"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-navy-muted transition-colors duration-150 hover:bg-slate-100 hover:text-navy disabled:pointer-events-none disabled:opacity-45 sm:h-8 sm:px-2.5 whitespace-nowrap shrink-0"
                >
                  <RotateCw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span className="hidden sm:inline">Rotate R</span>
                </button>
                {rotation !== 0 && (
                  <span className="pl-0.5 font-mono text-xs text-slate-500 tabular-nums">
                    {rotation}°
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setZoomed(false);
                      onStartCrop();
                    }}
                    disabled={isBusy}
                    title={hasCrop ? 'Edit crop region' : 'Crop image region before OCR'}
                    className={`inline-flex h-9 items-center gap-1.5 border px-2.5 text-xs font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-45 sm:h-8 whitespace-nowrap shrink-0 ${
                      hasCrop
                        ? 'rounded-l-lg border-orange-200 bg-orange-50 text-brand hover:bg-orange-100/70'
                        : 'rounded-lg border-slate-200 bg-white text-navy-muted hover:border-slate-300 hover:bg-slate-50 hover:text-navy'
                    }`}
                  >
                    <Crop className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{hasCrop ? 'Edit Crop' : 'Crop'}</span>
                  </button>
                  {hasCrop && (
                    <button
                      type="button"
                      onClick={onResetCrop}
                      disabled={isBusy}
                      aria-label="Clear crop region"
                      title="Reset crop to full image"
                      className="inline-flex h-9 w-8 items-center justify-center rounded-r-lg border border-l-0 border-orange-200 bg-orange-50 text-brand transition-colors duration-150 hover:bg-orange-100 hover:text-orange-800 disabled:pointer-events-none disabled:opacity-45 sm:h-8 sm:w-7"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enhanceContrast}
                  onClick={onToggleContrast}
                  disabled={isBusy}
                  title="Convert to high-contrast grayscale before OCR for faint scans or receipts"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-45 sm:h-8 whitespace-nowrap shrink-0 ${
                    enhanceContrast
                      ? 'border-orange-200 bg-orange-50 text-brand'
                      : 'border-slate-200 bg-white text-navy-muted hover:border-slate-300 hover:bg-slate-50 hover:text-navy'
                  }`}
                >
                  <Contrast className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="sm:hidden">Contrast</span>
                  <span className="hidden sm:inline">Enhance Contrast</span>
                </button>

                <button
                  type="button"
                  onClick={() => setZoomed((prev) => !prev)}
                  aria-label={zoomed ? 'Fit image to frame' : 'Inspect image at full size'}
                  title={zoomed ? 'Fit to frame' : 'Inspect full size'}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors duration-150 hover:bg-slate-50 hover:text-slate-900 sm:h-8 sm:w-8"
                >
                  {zoomed ? (
                    <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
