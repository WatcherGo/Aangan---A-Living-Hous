export interface LoadedItemPhoto {
  dataUrl: string;
  width: number;
  height: number;
  originalName: string;
}

const MAX_DIMENSION_PX = 640;
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;
const HEIC_RE = /\.(heic|heif)$/i;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode selected image.'));
    img.src = src;
  });
}

function fitBounds(
  srcW: number,
  srcH: number,
  maxSide: number,
): { width: number; height: number } {
  if (srcW <= 0 || srcH <= 0) {
    return { width: maxSide, height: maxSide };
  }
  const largest = Math.max(srcW, srcH);
  if (largest <= maxSide) {
    return { width: srcW, height: srcH };
  }
  const scale = maxSide / largest;
  return {
    width: Math.max(1, Math.round(srcW * scale)),
    height: Math.max(1, Math.round(srcH * scale)),
  };
}

/**
 * Decodes an image File via FileReader data URL (avoids blob: CSP restrictions),
 * downscales to at most 640px, and returns a PNG data URL for cutout preview.
 */
export async function loadItemPhotoFile(file: File): Promise<LoadedItemPhoto> {
  const hasImageMime = file.type.startsWith('image/');
  const hasImageExt = IMAGE_EXT_RE.test(file.name);
  if (!hasImageMime && !hasImageExt) {
    throw new Error('Please choose an image file (JPEG, PNG, or WebP).');
  }

  const isHeic = HEIC_RE.test(file.name) || /image\/(heic|heif)/i.test(file.type);

  let rawDataUrl: string;
  try {
    rawDataUrl = await readFileAsDataUrl(file);
  } catch {
    throw new Error('Could not read this file. Try another JPEG, PNG, or WebP photo.');
  }

  let image: HTMLImageElement;
  try {
    image = await loadImageElement(rawDataUrl);
  } catch {
    if (isHeic) {
      throw new Error(
        'HEIC/HEIF images are not supported by this browser. Please upload a JPEG, PNG, or WebP photo.',
      );
    }
    throw new Error(
      'Could not decode this image. Please choose a standard JPEG, PNG, or WebP photo.',
    );
  }

  const { width, height } = fitBounds(
    image.naturalWidth || image.width,
    image.naturalHeight || image.height,
    MAX_DIMENSION_PX,
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width,
    height,
    originalName: file.name || 'item.png',
  };
}
