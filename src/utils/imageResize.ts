export interface ResizedImageResult {
  dataUrl: string;
  width: number;
  height: number;
}

const MAX_DIMENSION_PX = 384;

/**
 * Loads an image File, downscales it on a canvas so neither side exceeds 384px,
 * and returns a compact Data URL for state storage.
 */
export async function resizePhotoForPixelPet(
  file: File,
  maxDimension: number = MAX_DIMENSION_PX,
  format: 'image/jpeg' | 'image/png' = 'image/jpeg',
): Promise<ResizedImageResult> {
  const hasImageMime = file.type.startsWith('image/');
  const hasImageExt = /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name);
  if (!hasImageMime && !hasImageExt) {
    throw new Error('Please choose a valid image file.');
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    const image = await loadImage(objectUrl);
    const { width, height } = fitDimensions(
      image.naturalWidth || image.width,
      image.naturalHeight || image.height,
      maxDimension,
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);

    const dataUrl =
      format === 'image/png'
        ? canvas.toDataURL('image/png')
        : canvas.toDataURL('image/jpeg', 0.86);
    return { dataUrl, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function fitDimensions(
  srcWidth: number,
  srcHeight: number,
  maxDimension: number,
): { width: number; height: number } {
  if (srcWidth <= 0 || srcHeight <= 0) {
    return { width: maxDimension, height: maxDimension };
  }

  const largestSide = Math.max(srcWidth, srcHeight);
  if (largestSide <= maxDimension) {
    return { width: srcWidth, height: srcHeight };
  }

  const scale = maxDimension / largestSide;
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode selected image.'));
    img.src = src;
  });
}
