import { extractGoogleDriveFileId } from './helpers.js';

function detectBufferMimeType(bytes) {
  if (!bytes || bytes.length < 4) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return 'image/png';
}

function bufferToDataUrl(bytes, mimeType = 'image/png') {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  if (typeof btoa === 'function') {
    return `data:${mimeType};base64,${btoa(binary)}`;
  }
  if (typeof Buffer !== 'undefined') {
    return `data:${mimeType};base64,${Buffer.from(bytes).toString('base64')}`;
  }
  return null;
}

/**
 * Converts a Blob, File, ArrayBuffer/Uint8Array, or Base64 data:image/* string
 * into a resized WebP Data URL using an offscreen <canvas>.
 */
export async function convertToWebp(source, maxWidth = 800, quality = 0.8) {
  if (!source) return null;

  let uint8 = null;
  let blobSource = null;
  let dataUrlFallback = typeof source === 'string' ? source.trim() : null;

  if (source instanceof ArrayBuffer) {
    uint8 = new Uint8Array(source);
    blobSource = new Blob([uint8], { type: detectBufferMimeType(uint8) });
  } else if (ArrayBuffer.isView(source)) {
    uint8 = new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
    blobSource = new Blob([uint8], { type: detectBufferMimeType(uint8) });
  } else if (typeof Blob !== 'undefined' && source instanceof Blob) {
    blobSource = source;
  } else if (typeof source === 'string') {
    if (!dataUrlFallback.startsWith('data:image/')) {
      return dataUrlFallback;
    }
  } else {
    return null;
  }

  // Fallback for non-DOM environments (e.g., Node unit verification scripts)
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    if (dataUrlFallback) return dataUrlFallback;
    if (uint8) return bufferToDataUrl(uint8, detectBufferMimeType(uint8));
    return null;
  }

  let objectUrl = null;
  const imgSrc = blobSource ? (objectUrl = URL.createObjectURL(blobSource)) : dataUrlFallback;

  try {
    const webpDataUrl = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          let targetWidth = img.naturalWidth || img.width || maxWidth;
          let targetHeight = img.naturalHeight || img.height || maxWidth;

          if (targetWidth > maxWidth && targetWidth > 0) {
            targetHeight = Math.max(1, Math.round(targetHeight * (maxWidth / targetWidth)));
            targetWidth = maxWidth;
          }

          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, targetWidth);
          canvas.height = Math.max(1, targetHeight);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas 2D context unavailable'));
            return;
          }

          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const result = canvas.toDataURL('image/webp', quality);
          resolve(result);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('Failed to decode image for WebP conversion'));
      img.src = imgSrc;
    });

    return webpDataUrl;
  } catch {
    // Graceful fallback if decoding or canvas WebP fails
    if (dataUrlFallback) return dataUrlFallback;
    if (uint8) return bufferToDataUrl(uint8, detectBufferMimeType(uint8));
    return null;
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

/**
 * Normalizes a cell photo value from Excel into lightweight WebP format:
 * - Base64 data:image/* -> resized WebP data URL via convertToWebp
 * - Google Drive URL -> wsrv.nl WebP proxy around lh3.googleusercontent.com/d/<fileId>
 * - External http/https image URL -> wsrv.nl WebP proxy
 */
export async function normalizeExcelImage(value) {
  if (!value || typeof value !== 'string') return null;
  let trimmed = value.trim();
  if (!trimmed || trimmed === '-') return null;

  const formulaMatch = trimmed.match(/^=\s*(?:HYPERLINK|IMAGE)\s*\(\s*["']([^"']+)["']/i);
  if (formulaMatch) {
    trimmed = formulaMatch[1].trim();
  }

  if (trimmed.startsWith('data:image/')) {
    return await convertToWebp(trimmed);
  }

  if (trimmed.includes('wsrv.nl/?url=')) {
    return trimmed;
  }

  const driveFileId = extractGoogleDriveFileId(trimmed);
  if (driveFileId) {
    const lh3Url = `https://lh3.googleusercontent.com/d/${driveFileId}`;
    return `https://wsrv.nl/?url=${encodeURIComponent(lh3Url)}&w=800&output=webp&q=80`;
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return `https://wsrv.nl/?url=${encodeURIComponent(trimmed)}&w=800&output=webp&q=80`;
  }

  // Only treat local/relative strings as images if they look like an actual image path/file
  if (trimmed.startsWith('/') || /\.(jpe?g|png|webp|gif|svg|avif)(\?.*)?$/i.test(trimmed)) {
    return trimmed;
  }

  return null;
}
