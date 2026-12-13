import {
  ACCEPTED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_OCR_DIMENSION_PX,
} from '../config/ocr';
import type { LoadedImage, PreprocessOptions } from '../types/ocr';

export class ImageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageValidationError';
  }
}

export function validateImageFile(file: File): void {
  if (!file) {
    throw new ImageValidationError('No image file was provided.');
  }

  const isKnownMime = (ACCEPTED_MIME_TYPES as readonly string[]).includes(file.type);
  const looksLikeImage = file.type.startsWith('image/');

  if (!isKnownMime && !looksLikeImage) {
    throw new ImageValidationError(
      'Unsupported file format. Please upload a PNG, JPG, WebP, BMP, or GIF image.',
    );
  }

  if (file.size === 0) {
    throw new ImageValidationError('This file is empty. Please choose another image.');
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new ImageValidationError(
      'Image exceeds the 25 MB limit. Please resize or compress the file before uploading.',
    );
  }
}

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new ImageValidationError(
          'Could not decode this image. The file may be corrupted or in an unsupported format.',
        ),
      );
    img.src = url;
  });
}

export async function createLoadedImage(file: File): Promise<LoadedImage> {
  validateImageFile(file);

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(objectUrl);
    if (img.naturalWidth === 0 || img.naturalHeight === 0) {
      throw new ImageValidationError('Image dimensions are invalid (0×0).');
    }

    const fallbackName = file.name?.trim() || `clipboard-image-${Date.now()}.png`;

    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      objectUrl,
      name: fallbackName,
      size: file.size,
      mimeType: file.type || 'image/png',
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

/**
 * Produces an OCR-ready source. Returns the original Blob directly when no rotation,
 * contrast enhancement, or downscaling is needed (zero extra memory/CPU overhead).
 */
export async function prepareImageForOcr(
  loaded: LoadedImage,
  options: PreprocessOptions,
): Promise<Blob | HTMLCanvasElement> {
  const needsDownscale =
    loaded.width > MAX_OCR_DIMENSION_PX || loaded.height > MAX_OCR_DIMENSION_PX;
  const needsTransform =
    options.rotation !== 0 || options.enhanceContrast || needsDownscale;

  if (!needsTransform) {
    return loaded.file;
  }

  const img = await loadHtmlImage(loaded.objectUrl);

  const scale = needsDownscale
    ? Math.min(
        MAX_OCR_DIMENSION_PX / loaded.width,
        MAX_OCR_DIMENSION_PX / loaded.height,
      )
    : 1;

  const scaledWidth = Math.max(1, Math.round(loaded.width * scale));
  const scaledHeight = Math.max(1, Math.round(loaded.height * scale));
  const isQuarterTurn = options.rotation === 90 || options.rotation === 270;

  const canvas = document.createElement('canvas');
  canvas.width = isQuarterTurn ? scaledHeight : scaledWidth;
  canvas.height = isQuarterTurn ? scaledWidth : scaledHeight;

  const ctx = canvas.getContext('2d', { willReadFrequently: options.enhanceContrast });
  if (!ctx) {
    return loaded.file;
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((options.rotation * Math.PI) / 180);
  ctx.drawImage(
    img,
    -scaledWidth / 2,
    -scaledHeight / 2,
    scaledWidth,
    scaledHeight,
  );
  ctx.restore();

  if (options.enhanceContrast) {
    applyGrayscaleContrastStretch(ctx, canvas.width, canvas.height);
  }

  return canvas;
}

/**
 * Converts image pixels to luminance grayscale and stretches dynamic range
 * so faint receipts, low-contrast scans, and photos separate text cleanly.
 */
function applyGrayscaleContrastStretch(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  let minLum = 255;
  let maxLum = 0;

  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }

  const range = Math.max(1, maxLum - minLum);
  const contrastFactor = 1.25;

  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const normalized = ((lum - minLum) / range) * 255;
    const stretched = (normalized - 128) * contrastFactor + 128;
    const clamped = Math.max(0, Math.min(255, Math.round(stretched)));
    data[i] = clamped;
    data[i + 1] = clamped;
    data[i + 2] = clamped;
  }

  ctx.putImageData(imageData, 0, 0);
}
