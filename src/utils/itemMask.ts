import { CropRect, PolygonPoint } from '../types/itemCapture';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image data.'));
    img.src = src;
  });
}

export function box2dToCropRect(box2d: [number, number, number, number] | null): CropRect {
  if (!box2d) {
    return { x: 0.12, y: 0.12, width: 0.76, height: 0.76 };
  }
  const [y0, x0, y1, x1] = box2d;
  const x = Math.max(0, Math.min(0.95, x0 / 1000));
  const y = Math.max(0, Math.min(0.95, y0 / 1000));
  const right = Math.max(x + 0.05, Math.min(1, x1 / 1000));
  const bottom = Math.max(y + 0.05, Math.min(1, y1 / 1000));
  return {
    x,
    y,
    width: Math.max(0.05, right - x),
    height: Math.max(0.05, bottom - y),
  };
}

/**
 * Draws the normalized [y, x] (0..1000, full-image) polygon on a canvas,
 * clips the source photo to keep alpha transparency outside the outline,
 * and tightly crops the result to the polygon's bounds.
 */
export async function applyPolygonCutout(
  photoDataUrl: string,
  polygon: PolygonPoint[],
): Promise<{ dataUrl: string; width: number; height: number }> {
  if (!Array.isArray(polygon) || polygon.length < 20 || polygon.length > 80) {
    throw new Error('Outline polygon point count was invalid.');
  }

  const sourceImg = await loadImage(photoDataUrl);
  const srcW = sourceImg.naturalWidth || sourceImg.width;
  const srcH = sourceImg.naturalHeight || sourceImg.height;
  if (srcW <= 0 || srcH <= 0) {
    throw new Error('Source image dimensions are invalid.');
  }

  const pxPoints = polygon.map(([y, x]) => ({
    x: (Math.max(0, Math.min(1000, x)) / 1000) * srcW,
    y: (Math.max(0, Math.min(1000, y)) / 1000) * srcH,
  }));

  let minX = srcW;
  let minY = srcH;
  let maxX = 0;
  let maxY = 0;
  for (const pt of pxPoints) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const pad = 4;
  const cropX = Math.max(0, Math.floor(minX) - pad);
  const cropY = Math.max(0, Math.floor(minY) - pad);
  const cropW = Math.min(srcW - cropX, Math.ceil(maxX) - cropX + pad);
  const cropH = Math.min(srcH - cropY, Math.ceil(maxY) - cropY + pad);

  if (cropW < 12 || cropH < 12) {
    throw new Error('Outline polygon bounds were too small.');
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Output canvas context is unavailable.');
  }

  ctx.clearRect(0, 0, cropW, cropH);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pxPoints[0].x - cropX, pxPoints[0].y - cropY);
  for (let i = 1; i < pxPoints.length; i++) {
    ctx.lineTo(pxPoints[i].x - cropX, pxPoints[i].y - cropY);
  }
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(sourceImg, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  ctx.restore();

  // Verify the clipped area actually contains visible pixels
  const data = ctx.getImageData(0, 0, cropW, cropH).data;
  let visible = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 16) visible++;
  }
  const ratio = visible / (cropW * cropH);
  if (ratio < 0.02) {
    throw new Error('Outline polygon enclosed too little of the image.');
  }

  return {
    dataUrl: outCanvas.toDataURL('image/png'),
    width: cropW,
    height: cropH,
  };
}

/**
 * Crops the source image to a user-selected rectangle and exports a transparent-ready PNG.
 */
export async function cropImageManual(
  photoDataUrl: string,
  crop: CropRect,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const sourceImg = await loadImage(photoDataUrl);
  const srcW = sourceImg.naturalWidth || sourceImg.width;
  const srcH = sourceImg.naturalHeight || sourceImg.height;

  const sx = Math.max(0, Math.min(srcW - 1, Math.round(crop.x * srcW)));
  const sy = Math.max(0, Math.min(srcH - 1, Math.round(crop.y * srcH)));
  const sw = Math.max(8, Math.min(srcW - sx, Math.round(crop.width * srcW)));
  const sh = Math.max(8, Math.min(srcH - sy, Math.round(crop.height * srcH)));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = sw;
  outCanvas.height = sh;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Output canvas context is unavailable.');
  }
  outCtx.clearRect(0, 0, sw, sh);
  outCtx.drawImage(sourceImg, sx, sy, sw, sh, 0, 0, sw, sh);

  return {
    dataUrl: outCanvas.toDataURL('image/png'),
    width: sw,
    height: sh,
  };
}

/**
 * Tightly crops a transparent PNG to the bounding box of its visible pixels.
 */
export async function cropTransparentPng(
  pngDataUrl: string,
  options: { alphaThreshold?: number; padding?: number } = {},
): Promise<{ dataUrl: string; width: number; height: number }> {
  const alphaThreshold = options.alphaThreshold ?? 20;
  const padding = options.padding ?? 4;

  const sourceImg = await loadImage(pngDataUrl);
  const srcW = sourceImg.naturalWidth || sourceImg.width;
  const srcH = sourceImg.naturalHeight || sourceImg.height;
  if (srcW <= 0 || srcH <= 0) {
    throw new Error('Cutout image dimensions are invalid.');
  }

  const workCanvas = document.createElement('canvas');
  workCanvas.width = srcW;
  workCanvas.height = srcH;
  const workCtx = workCanvas.getContext('2d');
  if (!workCtx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  workCtx.clearRect(0, 0, srcW, srcH);
  workCtx.drawImage(sourceImg, 0, 0, srcW, srcH);
  const { data } = workCtx.getImageData(0, 0, srcW, srcH);

  let minX = srcW;
  let minY = srcH;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < srcH; y++) {
    const rowOffset = y * srcW * 4;
    for (let x = 0; x < srcW; x++) {
      if (data[rowOffset + x * 4 + 3] > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    throw new Error('No foreground object was detected. Try manual crop.');
  }

  const cropX = Math.max(0, minX - padding);
  const cropY = Math.max(0, minY - padding);
  const cropW = Math.min(srcW - cropX, maxX - minX + 1 + padding * 2);
  const cropH = Math.min(srcH - cropY, maxY - minY + 1 + padding * 2);

  if (cropW < 8 || cropH < 8) {
    throw new Error('Detected object was too small. Try manual crop.');
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Output canvas context is unavailable.');
  }

  outCtx.clearRect(0, 0, cropW, cropH);
  outCtx.drawImage(workCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

  return {
    dataUrl: outCanvas.toDataURL('image/png'),
    width: cropW,
    height: cropH,
  };
}
