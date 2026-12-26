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

function getRotatedBounds(
  baseWidth: number,
  baseHeight: number,
  skewAngle: number,
): { width: number; height: number } {
  const clamped = Math.max(-15, Math.min(15, skewAngle));
  if (Math.abs(clamped) < 0.05) {
    return { width: baseWidth, height: baseHeight };
  }
  const rad = (Math.abs(clamped) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    width: Math.max(1, Math.round(baseWidth * cos + baseHeight * sin)),
    height: Math.max(1, Math.round(baseWidth * sin + baseHeight * cos)),
  };
}

/**
 * Generates an actually-rotated (and deskewed) object URL for accurate crop and word overlay alignment.
 * Caller is responsible for revoking the returned URL when no longer needed.
 */
export async function renderRotatedPreviewUrl(
  loaded: LoadedImage,
  rotation: RotationDegrees,
  skewAngle = 0,
): Promise<{ url: string; width: number; height: number; isGenerated: boolean }> {
  const hasSkew = Math.abs(skewAngle) >= 0.05;
  if (rotation === 0 && !hasSkew) {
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

  const basePreviewW = quarter ? sh : sw;
  const basePreviewH = quarter ? sw : sh;
  const bounds = getRotatedBounds(basePreviewW, basePreviewH, skewAngle);

  const canvas = document.createElement('canvas');
  canvas.width = bounds.width;
  canvas.height = bounds.height;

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
  ctx.rotate(((rotation + skewAngle) * Math.PI) / 180);
  ctx.drawImage(img, -sw / 2, -sh / 2, sw, sh);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  );
  canvas.width = 0;
  canvas.height = 0;

  if (!blob) {
    return {
      url: loaded.objectUrl,
      width: loaded.width,
      height: loaded.height,
      isGenerated: false,
    };
  }

  const fullBaseW = quarter ? loaded.height : loaded.width;
  const fullBaseH = quarter ? loaded.width : loaded.height;
  const fullBounds = getRotatedBounds(fullBaseW, fullBaseH, skewAngle);

  return {
    url: URL.createObjectURL(blob),
    width: fullBounds.width,
    height: fullBounds.height,
    isGenerated: true,
  };
}

/**
 * Estimates dominant text-line tilt angle (-12° to +12°) using a fast two-pass
 * horizontal projection profile variance sweep on a downscaled grayscale bitmap.
 */
export async function detectSkewAngle(
  loaded: LoadedImage,
  rotation: RotationDegrees,
): Promise<number> {
  const img = await loadHtmlImage(loaded.objectUrl);
  const maxSample = 420;
  const isQuarter = rotation === 90 || rotation === 270;
  const baseW = isQuarter ? loaded.height : loaded.width;
  const baseH = isQuarter ? loaded.width : loaded.height;
  const scale = Math.min(1, maxSample / Math.max(baseW, baseH));
  const w = Math.max(32, Math.round(baseW * scale));
  const h = Math.max(32, Math.round(baseH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 0;

  const drawW = Math.round(loaded.width * scale);
  const drawH = Math.round(loaded.height * scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const darkBg = isDarkBackgroundImage(data, w, h);

  // Extract foreground ink coordinates (sampled to stay snappy even on dense pages)
  const histogram = new Uint32Array(256);
  const lums = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    let lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    if (darkBg) lum = 255 - lum;
    lums[p] = lum;
    histogram[lum]++;
  }

  // Otsu threshold to isolate text ink cleanly without relying on fixed 128
  const totalPixels = w * h;
  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * histogram[t];
  let sumBg = 0;
  let wBg = 0;
  let maxBetween = 0;
  let threshold = 128;
  for (let t = 0; t < 256; t++) {
    wBg += histogram[t];
    if (wBg === 0) continue;
    const wFg = totalPixels - wBg;
    if (wFg === 0) break;
    sumBg += t * histogram[t];
    const mBg = sumBg / wBg;
    const mFg = (sumAll - sumBg) / wFg;
    const between = wBg * wFg * (mBg - mFg) * (mBg - mFg);
    if (between > maxBetween) {
      maxBetween = between;
      threshold = t;
    }
  }

  // Collect ink pixel coordinates relative to image center (cap at ~24,000 points for speed)
  const step = Math.max(1, Math.floor(Math.sqrt(totalPixels / 28000)));
  const xs: number[] = [];
  const ys: number[] = [];
  const cx = w / 2;
  const cy = h / 2;

  for (let y = 0; y < h; y += step) {
    const row = y * w;
    for (let x = 0; x < w; x += step) {
      if (lums[row + x] < threshold) {
        xs.push(x - cx);
        ys.push(y - cy);
      }
    }
  }

  canvas.width = 0;
  canvas.height = 0;

  if (xs.length < 120) return 0;

  const diag = Math.ceil(Math.hypot(w, h));
  const bins = new Int32Array(diag + 2);
  const offset = diag / 2;

  const scoreAngle = (deg: number): number => {
    const rad = (deg * Math.PI) / 180;
    const sin = Math.sin(rad);
    const cos = Math.cos(rad);
    bins.fill(0);
    for (let i = 0; i < xs.length; i++) {
      const yRot = Math.round(xs[i] * sin + ys[i] * cos + offset);
      if (yRot >= 0 && yRot < bins.length) {
        bins[yRot]++;
      }
    }
    // Sum of squared differences between adjacent rows sharply peaks when text lines sit horizontal
    let score = 0;
    for (let i = 1; i < bins.length; i++) {
      const diff = bins[i] - bins[i - 1];
      score += diff * diff;
    }
    return score;
  };

  const zeroScore = scoreAngle(0);
  let bestAngle = 0;
  let bestScore = zeroScore;

  // Coarse pass (-12° to +12° in 1° steps)
  for (let deg = -12; deg <= 12; deg += 1) {
    const s = scoreAngle(deg);
    if (s > bestScore) {
      bestScore = s;
      bestAngle = deg;
    }
  }

  // Fine pass around coarse winner (±1.2° in 0.2° steps)
  const coarseWinner = bestAngle;
  for (let deg = coarseWinner - 1.2; deg <= coarseWinner + 1.2; deg += 0.2) {
    const clamped = Math.max(-15, Math.min(15, deg));
    const s = scoreAngle(clamped);
    if (s > bestScore) {
      bestScore = s;
      bestAngle = clamped;
    }
  }

  // Only apply deskew if it genuinely sharpens row separation compared to 0°
  if (Math.abs(bestAngle) < 0.4 || bestScore < zeroScore * 1.08) {
    return 0;
  }

  return Math.round(bestAngle * 2) / 2;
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
  const baseRotW = isQuarterTurn ? drawH : drawW;
  const baseRotH = isQuarterTurn ? drawW : drawH;
  const skewAngle = Math.max(-15, Math.min(15, options.skewAngle || 0));
  const rotBounds = getRotatedBounds(baseRotW, baseRotH, skewAngle);
  const rotCanvasW = rotBounds.width;
  const rotCanvasH = rotBounds.height;

  const appliedCrop = options.crop ? clampCropRect(options.crop) : FULL_CROP;

  // Step 1: Rotate (90°-step + fine deskew angle) & flatten transparency to crisp white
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
  rotCtx.rotate(((options.rotation + skewAngle) * Math.PI) / 180);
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
  const brightness = Math.max(-50, Math.min(50, options.brightness || 0));
  const threshold = options.threshold > 0 ? Math.max(10, Math.min(95, options.threshold)) : 0;

  if (options.enhanceContrast || shouldInvert || brightness !== 0 || threshold > 0) {
    processLuminancePixels(
      imageData.data,
      options.enhanceContrast,
      shouldInvert,
      brightness,
      threshold,
    );
    workCtx.putImageData(imageData, 0, 0);

    // Only sharpen grayscale/continuous-tone images (not already binarized)
    if (options.enhanceContrast && threshold === 0) {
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
 * Applies optional inversion, brightness shift, histogram percentile-clipped
 * grayscale contrast stretch, and optional crisp binary threshold.
 */
function processLuminancePixels(
  data: Uint8ClampedArray,
  enhanceContrast: boolean,
  invert: boolean,
  brightness: number,
  thresholdPct: number,
): void {
  const pixelCount = data.length / 4;
  const brightnessOffset = brightness * 2.55;

  // Fast path: inversion only
  if (!enhanceContrast && brightness === 0 && thresholdPct === 0 && invert) {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255 - data[i];
      data[i + 1] = 255 - data[i + 1];
      data[i + 2] = 255 - data[i + 2];
    }
    return;
  }

  // Fast path: brightness only (no grayscale conversion needed unless threshold/contrast active)
  if (!enhanceContrast && thresholdPct === 0) {
    for (let i = 0; i < data.length; i += 4) {
      const r = invert ? 255 - data[i] : data[i];
      const g = invert ? 255 - data[i + 1] : data[i + 1];
      const b = invert ? 255 - data[i + 2] : data[i + 2];
      data[i] = Math.max(0, Math.min(255, Math.round(r + brightnessOffset)));
      data[i + 1] = Math.max(0, Math.min(255, Math.round(g + brightnessOffset)));
      data[i + 2] = Math.max(0, Math.min(255, Math.round(b + brightnessOffset)));
    }
    return;
  }

  let pLow = 0;
  let pHigh = 255;

  if (enhanceContrast) {
    const histogram = new Uint32Array(256);

    for (let i = 0; i < data.length; i += 4) {
      let lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (invert) lum = 255 - lum;
      lum += brightnessOffset;
      const bin = Math.max(0, Math.min(255, Math.round(lum)));
      histogram[bin]++;
    }

    const lowTarget = Math.floor(pixelCount * 0.02);
    const highTarget = Math.floor(pixelCount * 0.98);

    let cumulative = 0;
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
  }

  const range = Math.max(16, pHigh - pLow);
  const contrastGain = 1.2;
  const cutoff = thresholdPct > 0 ? (thresholdPct / 100) * 255 : -1;

  for (let i = 0; i < data.length; i += 4) {
    let lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (invert) lum = 255 - lum;
    lum = Math.max(0, Math.min(255, lum + brightnessOffset));

    let value = lum;
    if (enhanceContrast) {
      const normalized = ((lum - pLow) / range) * 255;
      value = (normalized - 128) * contrastGain + 128;
    }

    if (cutoff >= 0) {
      value = value >= cutoff ? 255 : 0;
    }

    const clamped = Math.max(0, Math.min(255, Math.round(value)));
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
