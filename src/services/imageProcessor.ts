import {
  ACCEPTED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_OCR_DIMENSION_PX,
} from '../config/ocr';
import type {
  CropRect,
  LoadedImage,
  PreparedImage,
  PreprocessOptions,
  RotationDegrees,
} from '../types/ocr';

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

const FULL_CROP: CropRect = { x: 0, y: 0, width: 1, height: 1 };

export function clampCropRect(rect: CropRect): CropRect {
  const x = Math.max(0, Math.min(1, rect.x));
  const y = Math.max(0, Math.min(1, rect.y));
  const width = Math.max(0.01, Math.min(1 - x, rect.width));
  const height = Math.max(0.01, Math.min(1 - y, rect.height));
  return { x, y, width, height };
}

/**
 * Generates an actually-rotated object URL for accurate crop and SVG word overlay alignment.
 * Caller is responsible for revoking the returned URL when no longer needed.
 */
export async function renderRotatedPreviewUrl(
  loaded: LoadedImage,
  rotation: RotationDegrees,
): Promise<{ url: string; width: number; height: number; isGenerated: boolean }> {
  if (rotation === 0) {
    return {
      url: loaded.objectUrl,
      width: loaded.width,
      height: loaded.height,
      isGenerated: false,
    };
  }

  const img = await loadHtmlImage(loaded.objectUrl);
  const maxPreview = 2000;
  const scale = Math.min(1, maxPreview / Math.max(loaded.width, loaded.height));
  const sw = Math.max(1, Math.round(loaded.width * scale));
  const sh = Math.max(1, Math.round(loaded.height * scale));
  const quarter = rotation === 90 || rotation === 270;

  const canvas = document.createElement('canvas');
  canvas.width = quarter ? sh : sw;
  canvas.height = quarter ? sw : sh;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      url: loaded.objectUrl,
      width: loaded.width,
      height: loaded.height,
      isGenerated: false,
    };
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(img, -sw / 2, -sh / 2, sw, sh);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  );
  if (!blob) {
    return {
      url: loaded.objectUrl,
      width: loaded.width,
      height: loaded.height,
      isGenerated: false,
    };
  }

  const rotatedWidth = quarter ? loaded.height : loaded.width;
  const rotatedHeight = quarter ? loaded.width : loaded.height;

  return {
    url: URL.createObjectURL(blob),
    width: rotatedWidth,
    height: rotatedHeight,
    isGenerated: true,
  };
}

/**
 * Produces an OCR-ready image source along with exact pixel dimensions and the
 * normalized crop region applied relative to the rotated image.
 */
export async function prepareImageForOcr(
  loaded: LoadedImage,
  options: PreprocessOptions,
): Promise<PreparedImage> {
  const isQuarterTurn = options.rotation === 90 || options.rotation === 270;
  const rotatedWidth = isQuarterTurn ? loaded.height : loaded.width;
  const rotatedHeight = isQuarterTurn ? loaded.width : loaded.height;

  const appliedCrop = options.crop ? clampCropRect(options.crop) : FULL_CROP;
  const hasCrop =
    appliedCrop.x > 0.001 ||
    appliedCrop.y > 0.001 ||
    appliedCrop.width < 0.999 ||
    appliedCrop.height < 0.999;

  const needsDownscale =
    rotatedWidth > MAX_OCR_DIMENSION_PX || rotatedHeight > MAX_OCR_DIMENSION_PX;
  const needsTransform =
    options.rotation !== 0 || options.enhanceContrast || needsDownscale || hasCrop;

  if (!needsTransform) {
    return {
      source: loaded.file,
      width: loaded.width,
      height: loaded.height,
      appliedCrop: FULL_CROP,
    };
  }

  const img = await loadHtmlImage(loaded.objectUrl);

  // First build the rotated canvas (upscale cap applies to the cropped target for sharpness)
  const fullScale = needsDownscale
    ? Math.min(
        MAX_OCR_DIMENSION_PX / rotatedWidth,
        MAX_OCR_DIMENSION_PX / rotatedHeight,
      )
    : 1;

  // When cropping a small area from a high-res photo, keep full resolution inside the crop!
  const sourceScale = hasCrop ? 1 : fullScale;
  const drawW = Math.max(1, Math.round(loaded.width * sourceScale));
  const drawH = Math.max(1, Math.round(loaded.height * sourceScale));
  const rotCanvasW = isQuarterTurn ? drawH : drawW;
  const rotCanvasH = isQuarterTurn ? drawW : drawH;

  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = rotCanvasW;
  rotCanvas.height = rotCanvasH;

  const rotCtx = rotCanvas.getContext('2d');
  if (!rotCtx) {
    return {
      source: loaded.file,
      width: loaded.width,
      height: loaded.height,
      appliedCrop: FULL_CROP,
    };
  }

  rotCtx.fillStyle = '#ffffff';
  rotCtx.fillRect(0, 0, rotCanvasW, rotCanvasH);
  rotCtx.save();
  rotCtx.translate(rotCanvasW / 2, rotCanvasH / 2);
  rotCtx.rotate((options.rotation * Math.PI) / 180);
  rotCtx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  rotCtx.restore();

  // Extract crop region (and downscale only if cropped output itself exceeds max dimension)
  const sx = Math.round(appliedCrop.x * rotCanvasW);
  const sy = Math.round(appliedCrop.y * rotCanvasH);
  const sw = Math.max(1, Math.min(rotCanvasW - sx, Math.round(appliedCrop.width * rotCanvasW)));
  const sh = Math.max(1, Math.min(rotCanvasH - sy, Math.round(appliedCrop.height * rotCanvasH)));

  const cropNeedsScale = sw > MAX_OCR_DIMENSION_PX || sh > MAX_OCR_DIMENSION_PX;
  const finalScale = cropNeedsScale
    ? Math.min(MAX_OCR_DIMENSION_PX / sw, MAX_OCR_DIMENSION_PX / sh)
    : 1;
  const outW = Math.max(1, Math.round(sw * finalScale));
  const outH = Math.max(1, Math.round(sh * finalScale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;

  const outCtx = outCanvas.getContext('2d', {
    willReadFrequently: options.enhanceContrast,
  });
  if (!outCtx) {
    return {
      source: rotCanvas,
      width: rotCanvasW,
      height: rotCanvasH,
      appliedCrop: FULL_CROP,
    };
  }

  outCtx.fillStyle = '#ffffff';
  outCtx.fillRect(0, 0, outW, outH);
  outCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

  if (options.enhanceContrast) {
    applyGrayscaleContrastStretch(outCtx, outW, outH);
  }

  return {
    source: outCanvas,
    width: outW,
    height: outH,
    appliedCrop: {
      x: sx / rotCanvasW,
      y: sy / rotCanvasH,
      width: sw / rotCanvasW,
      height: sh / rotCanvasH,
    },
  };
}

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
