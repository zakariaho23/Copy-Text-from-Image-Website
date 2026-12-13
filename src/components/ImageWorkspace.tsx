import { useState } from 'react';
import type { DragEvent } from 'react';
import {
  Contrast,
  ImagePlus,
  Maximize2,
  Minimize2,
  RotateCcw,
  RotateCw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { LoadedImage, RotationDegrees } from '../types/ocr';
import { formatBytes } from '../services/textUtils';

interface ImageWorkspaceProps {
  image: LoadedImage | null;
  rotation: RotationDegrees;
  enhanceContrast: boolean;
  isBusy: boolean;
  onSelectFile: (file: File) => void;
  onTriggerUpload: () => void;
  onClearImage: () => void;
  onRotateLeft: () => void;
  onRotateRight: () => void;
  onToggleContrast: () => void;
}

export function ImageWorkspace({
  image,
  rotation,
  enhanceContrast,
  isBusy,
  onSelectFile,
  onTriggerUpload,
  onClearImage,
  onRotateLeft,
  onRotateRight,
  onToggleContrast,
}: ImageWorkspaceProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [zoomed, setZoomed] = useState(false);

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

  const isQuarterTurn = rotation === 90 || rotation === 270;

  return (
    <section
      aria-label="Source image"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex min-h-[420px] flex-col rounded-xl border bg-white transition-colors duration-150 lg:min-h-[600px] ${
        isDragging ? 'border-blue-500 bg-blue-50/30' : 'border-slate-200'
      }`}
    >
      {/* Pane Header */}
      <div className="flex h-12 items-center justify-between gap-4 border-b border-slate-200 px-4">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-900 whitespace-nowrap shrink-0">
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
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <button
            type="button"
            onClick={onTriggerUpload}
            className={`group flex w-full max-w-md flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 transition-colors duration-150 ${
              isDragging
                ? 'border-blue-500 bg-blue-50/60'
                : 'border-slate-300 bg-[#F8F9FB] hover:border-blue-400 hover:bg-blue-50/20'
            }`}
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors duration-150 group-hover:border-blue-200 group-hover:text-blue-600">
              <ImagePlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="font-display text-base font-semibold text-slate-900">
              {isDragging ? 'Drop image to load' : 'Drop an image or click to browse'}
            </p>
            <p className="mt-1.5 text-sm text-slate-600">
              You can also paste a screenshot anywhere with{' '}
              <kbd className="font-mono text-xs font-medium text-slate-800">Ctrl+V</kbd>
            </p>
            <p className="mt-5 font-mono text-xs text-slate-500 tabular-nums">
              PNG · JPG · WebP · BMP · GIF · Max 25 MB
            </p>
          </button>
        </div>
      ) : (
        <>
          <div
            className={`relative flex flex-1 items-center justify-center bg-[#F1F5F9]/75 p-4 sm:p-6 ${
              zoomed ? 'overflow-auto' : 'overflow-hidden'
            }`}
          >
            <img
              src={image.objectUrl}
              alt={`Uploaded source: ${image.name}`}
              className={`rounded border border-slate-200/80 bg-white transition-transform duration-200 ease-out ${
                zoomed
                  ? 'max-w-none'
                  : isQuarterTurn
                    ? 'max-h-[380px] max-w-[380px] object-contain sm:max-h-[440px] sm:max-w-[440px]'
                    : 'max-h-[460px] max-w-full object-contain'
              }`}
              style={{
                transform: `rotate(${rotation}deg)`,
                filter: enhanceContrast ? 'grayscale(100%) contrast(1.28)' : 'none',
              }}
            />

            {isDragging && (
              <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-lg border-2 border-dashed border-blue-500 bg-white/90">
                <span className="font-display text-sm font-semibold text-blue-700">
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
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-2.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onRotateLeft}
                disabled={isBusy}
                title="Rotate 90° counter-clockwise"
                className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Rotate L</span>
              </button>
              <button
                type="button"
                onClick={onRotateRight}
                disabled={isBusy}
                title="Rotate 90° clockwise"
                className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <RotateCw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Rotate R</span>
              </button>
              {rotation !== 0 && (
                <span className="pl-1 font-mono text-xs text-slate-500 tabular-nums">
                  {rotation}°
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                role="switch"
                aria-checked={enhanceContrast}
                onClick={onToggleContrast}
                disabled={isBusy}
                title="Convert to high-contrast grayscale before OCR for faint scans or receipts"
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-45 whitespace-nowrap shrink-0 ${
                  enhanceContrast
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Contrast className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Enhance Contrast</span>
              </button>

              <button
                type="button"
                onClick={() => setZoomed((prev) => !prev)}
                aria-label={zoomed ? 'Fit image to frame' : 'Inspect image at full size'}
                title={zoomed ? 'Fit to frame' : 'Inspect full size'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors duration-150 hover:bg-slate-50 hover:text-slate-900"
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
