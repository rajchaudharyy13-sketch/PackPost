import { CompressedImageAsset } from '../types/packpost';

export const DEFAULT_MAX_WIDTH = 512;
export const DEFAULT_JPEG_QUALITY = 0.7;

export interface CompressOptions {
  maxWidth?: number;
  quality?: number;
}

/**
 * Pure dimension calculation for max-width JPEG downscaling while preserving aspect ratio.
 */
export function calculateCompressedDimensions(
  originalWidth: number,
  originalHeight: number,
  maxWidth: number = DEFAULT_MAX_WIDTH
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(originalWidth));
  const safeH = Math.max(1, Math.round(originalHeight));
  const limit = Math.max(1, Math.round(maxWidth));

  if (safeW <= limit) {
    return { width: safeW, height: safeH };
  }

  const ratio = limit / safeW;
  return {
    width: limit,
    height: Math.max(1, Math.round(safeH * ratio)),
  };
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image file.'));
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode compressed JPEG image.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read compressed image payload.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read compressed image payload.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Extracts raw base64 payload from a data URL for Gemini inlineData parts.
 */
export function extractBase64FromDataUrl(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

/**
 * Generates a lightweight compressed JPEG (max 512px width, 0.70 quality) for fast multi-frame Gemini calls,
 * while preserving the original full-resolution Object URL in memory for Cover Studio.
 */
export async function compressImageForUpload(
  file: File,
  options: CompressOptions = {}
): Promise<CompressedImageAsset> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const maxWidth = options.maxWidth ?? DEFAULT_MAX_WIDTH;
  const quality = options.quality ?? DEFAULT_JPEG_QUALITY;
  const originalUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(originalUrl);
    const originalWidth = img.naturalWidth || img.width;
    const originalHeight = img.naturalHeight || img.height;

    const target = calculateCompressedDimensions(originalWidth, originalHeight, maxWidth);

    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable in this browser.');
    }

    ctx.fillStyle = '#09090B';
    ctx.fillRect(0, 0, target.width, target.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, target.width, target.height);

    const compressedBlob = await canvasToBlob(canvas, quality);
    const compressedDataUrl = await blobToDataUrl(compressedBlob);
    const compressedBase64 = extractBase64FromDataUrl(compressedDataUrl);

    return {
      id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      fileName: file.name,
      mimeType: file.type,
      originalUrl,
      originalWidth,
      originalHeight,
      originalBytes: file.size,
      compressedDataUrl,
      compressedBase64,
      compressedBlob,
      compressedWidth: target.width,
      compressedHeight: target.height,
      compressedBytes: compressedBlob.size,
    };
  } catch (err) {
    URL.revokeObjectURL(originalUrl);
    throw err;
  }
}

export function revokeImageAsset(asset: CompressedImageAsset | null): void {
  if (asset?.originalUrl) {
    URL.revokeObjectURL(asset.originalUrl);
  }
}
