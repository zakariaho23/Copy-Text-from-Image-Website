import {
  ACCEPTED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_OCR_DIMENSION_PX,
  MAX_UPSCALE_FACTOR,
  MIN_OCR_SHORT_SIDE_PX,
  OCR_QUIET_PADDING_PX,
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

  canvas.width = 0;
  canvas.height = 0;

  return {
    url: URL.createObjectURL(blob),
    width: rotatedWidth,
    height: rotatedHeight,
    isGenerated: true,
  };
}

/**
 * Computes optimal scale factor so small screenshots/crops are upscaled for Tesseract LSTM
 * while huge camera photos are safely bounded within MAX_OCR_DIMENSION_PX.
 */
function computeOptimalScale(width: number, height: number): number {
  const maxDim = Math.max(width, height);
  const minDim = Math.min(width, height);

  if (maxDim > MAX_OCR_DIMENSION_PX) {
    return MAX_OCR_DIMENSION_PX / maxDim;
  }

  // Small screenshots / narrow crops (including wide single-line strips) benefit from 2x–3x upscaling
  if (minDim < MIN_OCR_SHORT_SIDE_PX && maxDim < MAX_OCR_DIMENSION_PX) {
    const targetScale = Math.min(
      MAX_UPSCALE_FACTOR,
      MIN_OCR_SHORT_SIDE_PX / Math.max(1, minDim),
      MAX_OCR_DIMENSION_PX / Math.max(1, maxDim),
    );
    if (targetScale > 1.15) {
      return targetScale;
    }
  }

  return 1;
}

/**
 * Always renders through an offscreen canvas flattened onto white (#FFFFFF):
 * - Fixes transparent PNGs turning solid black inside Tesseract's Leptonica decoder
 * - Bakes browser EXIF orientation before sending to Web Worker
 * - Upscales small images/crops for sharper character recognition
 * - Adds white quiet-zone padding so edge characters aren't dropped
 * - Auto-inverts dark-background screenshots (light text on dark background)
 * - Uses robust histogram percentile contrast stretch + mild sharpening when requested
 */
export async function prepareImageForOcr(
  loaded: LoadedImage,
  options: PreprocessOptions,
): Promise<PreparedImage> {
  const img = await loadHtmlImage(loaded.objectUrl);
  const isQuarterTurn = options.rotation === 90 || options.rotation === 270;

  const drawW = Math.max(1, loaded.width);
  const drawH = Math.max(1, loaded.height);
  const rotCanvasW = isQuarterTurn ? drawH : drawW;
  const rotCanvasH = isQuarterTurn ? drawW : drawH;

  const appliedCrop = options.crop ? clampCropRect(options.crop) : FULL_CROP;

  // Step 1: Rotate & flatten transparency to crisp white on a base canvas
  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = rotCanvasW;
  rotCanvas.height = rotCanvasH;

  const rotCtx = rotCanvas.getContext('2d');
  if (!rotCtx) {
    throw new ImageValidationError('Browser could not initialize an image canvas for OCR.');
  }

  rotCtx.fillStyle = '#ffffff';
  rotCtx.fillRect(0, 0, rotCanvasW, rotCanvasH);
  rotCtx.save();
  rotCtx.translate(rotCanvasW / 2, rotCanvasH / 2);
  rotCtx.rotate((options.rotation * Math.PI) / 180);
  rotCtx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  rotCtx.restore();

  // Step 2: Crop rectangle in full-res rotated coordinates
  const sx = Math.round(appliedCrop.x * rotCanvasW);
  const sy = Math.round(appliedCrop.y * rotCanvasH);
  const sw = Math.max(1, Math.min(rotCanvasW - sx, Math.round(appliedCrop.width * rotCanvasW)));
  const sh = Math.max(1, Math.min(rotCanvasH - sy, Math.round(appliedCrop.height * rotCanvasH)));

  const scale = computeOptimalScale(sw, sh);
  const upscaled = scale > 1.05;
  const innerW = Math.max(1, Math.round(sw * scale));
  const innerH = Math.max(1, Math.round(sh * scale));

  // Add white quiet-zone padding inside the OCR canvas (subtracted when mapping bboxes back)
  const pad = OCR_QUIET_PADDING_PX;
  const outW = innerW + pad * 2;
  const outH = innerH + pad * 2;

  const workCanvas = document.createElement('canvas');
  workCanvas.width = innerW;
  workCanvas.height = innerH;

  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!workCtx) {
    throw new ImageValidationError('Browser could not allocate OCR processing canvas.');
  }

  workCtx.imageSmoothingEnabled = true;
  workCtx.imageSmoothingQuality = 'high';
  workCtx.fillStyle = '#ffffff';
  workCtx.fillRect(0, 0, innerW, innerH);
  workCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, innerW, innerH);

  // Step 3: Analyze luminance for dark-background detection (white text on dark UI/banners)
  const imageData = workCtx.getImageData(0, 0, innerW, innerH);
  const detectedDarkBg = isDarkBackgroundImage(imageData.data, innerW, innerH);
  const shouldInvert = options.invertColors || detectedDarkBg;
  const autoInverted = detectedDarkBg && !options.invertColors;

  if (options.enhanceContrast || shouldInvert) {
    processLuminancePixels(imageData.data, options.enhanceContrast, shouldInvert);
    workCtx.putImageData(imageData, 0, 0);

    if (options.enhanceContrast) {
      applyMildSharpen(workCtx, innerW, innerH);
    }
  }

  // Step 4: Composite into final padded canvas with solid white quiet border
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;

  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new ImageValidationError('Browser could not finalize OCR image canvas.');
  }

  outCtx.fillStyle = '#ffffff';
  outCtx.fillRect(0, 0, outW, outH);
  outCtx.drawImage(workCanvas, pad, pad);

  // Release temporary full-resolution canvases immediately for smoother batch runs
  rotCanvas.width = 0;
  rotCanvas.height = 0;
  workCanvas.width = 0;
  workCanvas.height = 0;

  return {
    source: outCanvas,
    width: outW,
    height: outH,
    innerWidth: innerW,
    innerHeight: innerH,
    paddingPx: pad,
    appliedCrop: {
      x: sx / rotCanvasW,
      y: sy / rotCanvasH,
      width: sw / rotCanvasW,
      height: sh / rotCanvasH,
    },
    autoInverted,
    upscaled,
  };
}

/**
 * Samples the outer border ring and overall histogram median to reliably detect
 * dark-mode screenshots / white text on dark backgrounds.
 */
function isDarkBackgroundImage(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): boolean {
  if (width < 8 || height < 8) return false;

  const borderStepX = Math.max(1, Math.floor(width / 60));
  const borderStepY = Math.max(1, Math.floor(height / 60));
  const borderBand = Math.max(2, Math.min(12, Math.floor(Math.min(width, height) * 0.08)));

  let borderSum = 0;
  let borderDarkCount = 0;
  let borderCount = 0;

  const sampleBorder = (idx: number) => {
    const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    borderSum += lum;
    if (lum < 110) borderDarkCount++;
    borderCount++;
  };

  for (let x = 0; x < width; x += borderStepX) {
    for (let y = 0; y < borderBand; y += 2) {
      sampleBorder((y * width + x) * 4);
      sampleBorder(((height - 1 - y) * width + x) * 4);
    }
  }

  for (let y = 0; y < height; y += borderStepY) {
    for (let x = 0; x < borderBand; x += 2) {
      sampleBorder((y * width + x) * 4);
      sampleBorder((y * width + (width - 1 - x)) * 4);
    }
  }

  if (borderCount === 0) return false;
  const meanBorder = borderSum / borderCount;
  const darkBorderRatio = borderDarkCount / borderCount;
  if (meanBorder >= 105 || darkBorderRatio < 0.6) return false;

  // Verify overall image is also dark-dominant (avoid inverting photos with dark borders)
  let globalSum = 0;
  let globalCount = 0;
  const stride = Math.max(1, Math.floor((width * height) / 4000)) * 4;
  for (let i = 0; i < data.length; i += stride) {
    globalSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    globalCount++;
  }
  const meanGlobal = globalCount > 0 ? globalSum / globalCount : 255;

  return meanGlobal < 120;
}

/**
 * Applies optional inversion and histogram percentile-clipped grayscale contrast stretch.
 * Clipping at 2% / 98% prevents a single black or white outlier pixel from ruining contrast.
 */
function processLuminancePixels(
  data: Uint8ClampedArray,
  enhanceContrast: boolean,
  invert: boolean,
): void {
  const pixelCount = data.length / 4;

  if (!enhanceContrast && invert) {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255 - data[i];
      data[i + 1] = 255 - data[i + 1];
      data[i + 2] = 255 - data[i + 2];
    }
    return;
  }

  const histogram = new Uint32Array(256);

  for (let i = 0; i < data.length; i += 4) {
    let lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    if (invert) lum = 255 - lum;
    histogram[Math.max(0, Math.min(255, lum))]++;
  }

  const lowTarget = Math.floor(pixelCount * 0.02);
  const highTarget = Math.floor(pixelCount * 0.98);

  let cumulative = 0;
  let pLow = 0;
  let pHigh = 255;

  for (let bin = 0; bin < 256; bin++) {
    cumulative += histogram[bin];
    if (cumulative >= lowTarget) {
      pLow = bin;
      break;
    }
  }

  cumulative = 0;
  for (let bin = 0; bin < 256; bin++) {
    cumulative += histogram[bin];
    if (cumulative >= highTarget) {
      pHigh = bin;
      break;
    }
  }

  const range = Math.max(16, pHigh - pLow);
  const contrastGain = 1.2;

  for (let i = 0; i < data.length; i += 4) {
    let lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (invert) lum = 255 - lum;
    const normalized = ((lum - pLow) / range) * 255;
    const stretched = (normalized - 128) * contrastGain + 128;
    const clamped = Math.max(0, Math.min(255, Math.round(stretched)));
    data[i] = clamped;
    data[i + 1] = clamped;
    data[i + 2] = clamped;
  }
}

/**
 * Gentle unsharp-style sharpening kernel for slightly blurry screenshots & phone photos.
 */
function applyMildSharpen(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  if (width * height > 6_000_000) return; // Skip very large canvases to stay snappy

  const src = ctx.getImageData(0, 0, width, height);
  const out = ctx.createImageData(width, height);
  const s = src.data;
  const d = out.data;

  // Copy edges intact
  d.set(s);

  const amount = 0.45; // Subtle crispness without ringing halos
  for (let y = 1; y < height - 1; y++) {
    const rowOffset = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = (rowOffset + x) * 4;
      const center = s[idx];
      const neighbors =
        s[idx - 4] +
        s[idx + 4] +
        s[idx - width * 4] +
        s[idx + width * 4];
      const sharpened = center + amount * (4 * center - neighbors) * 0.25;
      const clamped = Math.max(0, Math.min(255, Math.round(sharpened)));
      d[idx] = clamped;
      d[idx + 1] = clamped;
      d[idx + 2] = clamped;
      d[idx + 3] = 255;
    }
  }

  ctx.putImageData(out, 0, 0);
}
