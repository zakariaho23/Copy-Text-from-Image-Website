import {
  ACCEPTED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_OCR_DIMENSION_PX,
} from '../config/ocr';
import type { CropRegion, LoadedImage, PreprocessOptions, RotationDegrees } from '../types/ocr';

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

const MAX_CANVAS_AREA = 12_000_000;

export function isEffectiveCrop(crop?: CropRegion | null): crop is CropRegion {
  if (!crop) return false;
  return (
    crop.x > 0.002 ||
    crop.y > 0.002 ||
    crop.width < 0.998 ||
    crop.height < 0.998
  );
}

/**
 * Shared helper that draws the rotated + cropped region of an image onto a canvas
 * at the requested maximum output dimension.
 */
async function drawTransformedCanvas(
  loaded: LoadedImage,
  rotation: RotationDegrees,
  crop: CropRegion | null | undefined,
  maxOutputDim: number,
  willReadFrequently = false,
): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null> {
  const img = await loadHtmlImage(loaded.objectUrl);
  const isQuarterTurn = rotation === 90 || rotation === 270;
  const rotW = isQuarterTurn ? loaded.height : loaded.width;
  const rotH = isQuarterTurn ? loaded.width : loaded.height;

  const activeCrop = isEffectiveCrop(crop)
    ? crop
    : { x: 0, y: 0, width: 1, height: 1 };
  const sx = Math.max(0, Math.round(activeCrop.x * rotW));
  const sy = Math.max(0, Math.round(activeCrop.y * rotH));
  const sw = Math.max(1, Math.min(rotW - sx, Math.round(activeCrop.width * rotW)));
  const sh = Math.max(1, Math.min(rotH - sy, Math.round(activeCrop.height * rotH)));

  const outScale =
    sw > maxOutputDim || sh > maxOutputDim
      ? Math.min(maxOutputDim / sw, maxOutputDim / sh)
      : 1;
  const outW = Math.max(1, Math.round(sw * outScale));
  const outH = Math.max(1, Math.round(sh * outScale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { willReadFrequently });
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);

  if (rotation === 0) {
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
    return { canvas, ctx };
  }

  const areaScale =
    rotW * rotH > MAX_CANVAS_AREA ? Math.sqrt(MAX_CANVAS_AREA / (rotW * rotH)) : 1;
  const tmpW = Math.max(1, Math.round(rotW * areaScale));
  const tmpH = Math.max(1, Math.round(rotH * areaScale));
  const drawW = Math.max(1, Math.round(loaded.width * areaScale));
  const drawH = Math.max(1, Math.round(loaded.height * areaScale));

  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = tmpW;
  rotCanvas.height = tmpH;
  const rotCtx = rotCanvas.getContext('2d');
  if (!rotCtx) return null;

  rotCtx.fillStyle = '#ffffff';
  rotCtx.fillRect(0, 0, tmpW, tmpH);
  rotCtx.save();
  rotCtx.translate(tmpW / 2, tmpH / 2);
  rotCtx.rotate((rotation * Math.PI) / 180);
  rotCtx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  rotCtx.restore();

  ctx.drawImage(
    rotCanvas,
    sx * areaScale,
    sy * areaScale,
    sw * areaScale,
    sh * areaScale,
    0,
    0,
    outW,
    outH,
  );

  return { canvas, ctx };
}

/**
 * Produces an OCR-ready source. Returns the original Blob directly when no rotation,
 * crop, contrast enhancement, or downscaling is needed (zero extra memory/CPU overhead).
 */
export async function prepareImageForOcr(
  loaded: LoadedImage,
  options: PreprocessOptions,
): Promise<Blob | HTMLCanvasElement> {
  const hasCrop = isEffectiveCrop(options.crop);
  const needsDownscale =
    !hasCrop &&
    (loaded.width > MAX_OCR_DIMENSION_PX || loaded.height > MAX_OCR_DIMENSION_PX);
  const needsTransform =
    options.rotation !== 0 || options.enhanceContrast || needsDownscale || hasCrop;

  if (!needsTransform) {
    return loaded.file;
  }

  const rendered = await drawTransformedCanvas(
    loaded,
    options.rotation,
    options.crop,
    MAX_OCR_DIMENSION_PX,
    options.enhanceContrast,
  );
  if (!rendered) {
    return loaded.file;
  }

  if (options.enhanceContrast) {
    applyGrayscaleContrastStretch(rendered.ctx, rendered.canvas.width, rendered.canvas.height);
  }

  return rendered.canvas;
}

/**
 * Renders a lightweight preview ObjectURL when rotation or crop is applied
 * so the displayed image matches the exact OCR orientation and region.
 */
export async function renderPreviewObjectUrl(
  loaded: LoadedImage,
  rotation: RotationDegrees,
  crop?: CropRegion | null,
): Promise<string | null> {
  const hasCrop = isEffectiveCrop(crop);
  if (rotation === 0 && !hasCrop) {
    return null;
  }

  const rendered = await drawTransformedCanvas(loaded, rotation, crop, 1800, false);
  if (!rendered) {
    return null;
  }

  return new Promise((resolve) => {
    rendered.canvas.toBlob(
      (blob) => {
        resolve(blob ? URL.createObjectURL(blob) : null);
      },
      'image/jpeg',
      0.92,
    );
  });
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
