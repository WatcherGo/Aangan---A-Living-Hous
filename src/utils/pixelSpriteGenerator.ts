import { PetSpriteSheet } from '../types/pet';

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const OUTLINE_HEX = '#1D1B18';
const OUTLINE_RGB: RgbColor = { r: 29, g: 27, b: 24 };

function hexToRgb(hex: string): RgbColor | null {
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Perceptual weighted Euclidean color distance (scaled 0..~255).
 */
function colorDistance(a: RgbColor, b: RgbColor): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt((2 * dr * dr + 4 * dg * dg + 3 * db * db) / 9);
}

function buildQuantizePalette(coatHexColors: string[]): {
  hexList: string[];
  rgbList: RgbColor[];
} {
  const baseRgb = coatHexColors
    .map(hexToRgb)
    .filter((c): c is RgbColor => Boolean(c));

  const palette: RgbColor[] = [...baseRgb];

  const shiftRgb = (c: RgbColor, delta: number): RgbColor => ({
    r: Math.max(0, Math.min(255, c.r + delta)),
    g: Math.max(0, Math.min(255, c.g + delta)),
    b: Math.max(0, Math.min(255, c.b + delta)),
  });

  if (palette.length > 0) {
    const primary = palette[0];
    // Add highlight, mid-light, shadow, and deep-shadow ramps for richer 64x64 fur shading
    palette.push(shiftRgb(primary, 30));
    palette.push(shiftRgb(primary, 14));
    palette.push(shiftRgb(primary, -22));
    palette.push(shiftRgb(primary, -44));

    if (baseRgb.length > 1) {
      const secondary = baseRgb[1];
      palette.push(shiftRgb(secondary, 22));
      palette.push(shiftRgb(secondary, -26));
    }
  }

  // Ensure dark feature tone (eyes/nose) and crisp highlight tone exist in palette
  const hasDarkFeature = palette.some((c) => colorDistance(c, OUTLINE_RGB) < 38);
  if (!hasDarkFeature) {
    palette.push({ r: 42, g: 36, b: 32 });
  }
  const hasBrightFeature = palette.some((c) => c.r > 230 && c.g > 225 && c.b > 215);
  if (!hasBrightFeature) {
    palette.push({ r: 246, g: 242, b: 232 });
  }

  // Deduplicate very close shades while supporting up to 12 distinct coat shades
  const uniqueRgb: RgbColor[] = [];
  for (const candidate of palette) {
    if (!uniqueRgb.some((existing) => colorDistance(existing, candidate) < 8)) {
      uniqueRgb.push(candidate);
    }
  }

  const finalRgb = (uniqueRgb.length > 0 ? uniqueRgb : [OUTLINE_RGB]).slice(0, 12);
  return {
    hexList: finalRgb.map(rgbToHex),
    rgbList: finalRgb,
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load Front photo for sprite creation.'));
    img.src = src;
  });
}

function medianChannel(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function sampleCornerBackground(data: Uint8ClampedArray, size: number): RgbColor {
  const rVals: number[] = [];
  const gVals: number[] = [];
  const bVals: number[] = [];
  const patch = 8;

  const corners = [
    [0, 0],
    [size - patch, 0],
    [0, size - patch],
    [size - patch, size - patch],
  ];

  for (const [cx, cy] of corners) {
    for (let y = cy; y < cy + patch; y++) {
      for (let x = cx; x < cx + patch; x++) {
        const idx = (y * size + x) * 4;
        rVals.push(data[idx]);
        gVals.push(data[idx + 1]);
        bVals.push(data[idx + 2]);
      }
    }
  }

  return {
    r: medianChannel(rVals),
    g: medianChannel(gVals),
    b: medianChannel(bVals),
  };
}

function removePlainBackground(
  data: Uint8ClampedArray,
  size: number,
  coatPalette: RgbColor[],
): Uint8Array {
  const bgColor = sampleCornerBackground(data, size);
  const mask = new Uint8Array(size * size); // 1 = foreground, 0 = background
  mask.fill(1);

  const visited = new Uint8Array(size * size);
  const queue: number[] = [];

  const getPixel = (idx: number): RgbColor => {
    const p = idx * 4;
    return { r: data[p], g: data[p + 1], b: data[p + 2] };
  };

  const minDistToCoat = (px: RgbColor): number => {
    if (coatPalette.length === 0) return 999;
    let best = 999;
    for (const c of coatPalette) {
      const d = colorDistance(px, c);
      if (d < best) best = d;
    }
    return best;
  };

  // Seed flood fill from perimeter pixels matching corner background tolerance
  for (let i = 0; i < size; i++) {
    const borderIndices = [
      i, // top row
      (size - 1) * size + i, // bottom row
      i * size, // left col
      i * size + (size - 1), // right col
    ];
    for (const idx of borderIndices) {
      if (visited[idx]) continue;
      const px = getPixel(idx);
      const bgDist = colorDistance(px, bgColor);
      const coatDist = minDistToCoat(px);
      if (bgDist <= 56 && !(coatDist < 20 && bgDist > 30)) {
        visited[idx] = 1;
        mask[idx] = 0;
        queue.push(idx);
      }
    }
  }

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const cx = curr % size;
    const cy = Math.floor(curr / size);
    const parentPx = getPixel(curr);

    const neighbors: number[] = [];
    if (cx > 0) neighbors.push(curr - 1);
    if (cx < size - 1) neighbors.push(curr + 1);
    if (cy > 0) neighbors.push(curr - size);
    if (cy < size - 1) neighbors.push(curr + size);

    for (const nIdx of neighbors) {
      if (visited[nIdx]) continue;
      visited[nIdx] = 1;

      const px = getPixel(nIdx);
      const bgDist = colorDistance(px, bgColor);
      const stepDist = colorDistance(px, parentPx);
      const coatDist = minDistToCoat(px);

      const isProtectedCoat = coatDist < 22 && bgDist > 26;
      if (!isProtectedCoat && (bgDist <= 50 || (bgDist <= 72 && stepDist <= 22))) {
        mask[nIdx] = 0;
        queue.push(nIdx);
      }
    }
  }

  // Fallback oval trim if background removal left almost everything (>92%) or erased too much (<12%)
  let fgCount = 0;
  for (let i = 0; i < mask.length; i++) fgCount += mask[i];
  const fgRatio = fgCount / mask.length;

  if (fgRatio < 0.12 || fgRatio > 0.92) {
    const half = size / 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x - half + 0.5) / (half * 0.86);
        const ny = (y - half + 0.5) / (half * 0.88);
        mask[y * size + x] = nx * nx + ny * ny <= 1 ? 1 : 0;
      }
    }
  }

  // Remove isolated 1-pixel foreground islands and fill enclosed 1-pixel background pinholes
  const cleaned = new Uint8Array(mask);
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const idx = y * size + x;
      const neighborSum =
        mask[idx - 1] + mask[idx + 1] + mask[idx - size] + mask[idx + size];
      if (mask[idx] === 1 && neighborSum === 0) {
        cleaned[idx] = 0;
      } else if (mask[idx] === 0 && neighborSum === 4) {
        cleaned[idx] = 1;
      }
    }
  }

  return cleaned;
}

const BAYER_2X2 = [
  [-2, 2],
  [1, -1],
];

/**
 * Generates a crisp high-detail 64x64 transparent PNG sprite entirely client-side from
 * the user's Front photo and the learned coatColors palette.
 */
export async function createPixelSpriteFromPhoto(
  frontPhotoDataUrl: string,
  coatColors: string[],
): Promise<PetSpriteSheet> {
  const image = await loadImage(frontPhotoDataUrl);
  const srcW = image.naturalWidth || image.width;
  const srcH = image.naturalHeight || image.height;
  const cropSide = Math.min(srcW, srcH);
  const sx = Math.floor((srcW - cropSide) / 2);
  const sy = Math.floor((srcH - cropSide) / 2);

  const workSize = 128;
  const workCanvas = document.createElement('canvas');
  workCanvas.width = workSize;
  workCanvas.height = workSize;
  const workCtx = workCanvas.getContext('2d');
  if (!workCtx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  workCtx.imageSmoothingEnabled = true;
  workCtx.imageSmoothingQuality = 'high';
  workCtx.drawImage(image, sx, sy, cropSide, cropSide, 0, 0, workSize, workSize);

  const { hexList, rgbList } = buildQuantizePalette(coatColors);
  const workImageData = workCtx.getImageData(0, 0, workSize, workSize);
  const fgMask = removePlainBackground(workImageData.data, workSize, rgbList);

  // Apply alpha mask and compute tight bounding box
  let minX = workSize;
  let minY = workSize;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < workSize; y++) {
    for (let x = 0; x < workSize; x++) {
      const idx = y * workSize + x;
      const p = idx * 4;
      if (fgMask[idx] === 1) {
        workImageData.data[p + 3] = 255;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      } else {
        workImageData.data[p + 3] = 0;
      }
    }
  }
  workCtx.putImageData(workImageData, 0, 0);

  if (maxX < minX || maxY < minY) {
    minX = 8;
    minY = 8;
    maxX = workSize - 9;
    maxY = workSize - 9;
  }

  const bboxW = maxX - minX + 1;
  const bboxH = maxY - minY + 1;

  // Downscale cleanly to 64x64 with crisp sampling inside a 4px margin (max 56x56)
  const spriteSize = 64;
  const innerMax = 56;
  const scale = Math.min(innerMax / bboxW, innerMax / bboxH);
  const drawW = Math.max(16, Math.round(bboxW * scale));
  const drawH = Math.max(16, Math.round(bboxH * scale));
  const drawX = Math.floor((spriteSize - drawW) / 2);
  const drawY = Math.floor((spriteSize - drawH) / 2);

  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = spriteSize;
  spriteCanvas.height = spriteSize;
  const spriteCtx = spriteCanvas.getContext('2d');
  if (!spriteCtx) {
    throw new Error('Sprite canvas 2D context is unavailable.');
  }

  spriteCtx.imageSmoothingEnabled = false;
  spriteCtx.clearRect(0, 0, spriteSize, spriteSize);
  spriteCtx.drawImage(
    workCanvas,
    minX,
    minY,
    bboxW,
    bboxH,
    drawX,
    drawY,
    drawW,
    drawH,
  );

  // Quantize opaque pixels to the 10-12 shade coat palette with subtle 2x2 Bayer fur dithering
  const spriteData = spriteCtx.getImageData(0, 0, spriteSize, spriteSize);
  const pixels = spriteData.data;
  const opaqueGrid = new Uint8Array(spriteSize * spriteSize);

  for (let y = 0; y < spriteSize; y++) {
    for (let x = 0; x < spriteSize; x++) {
      const i = y * spriteSize + x;
      const p = i * 4;
      if (pixels[p + 3] >= 128) {
        opaqueGrid[i] = 1;
        const dither = BAYER_2X2[y & 1][x & 1];
        const srcRgb: RgbColor = {
          r: Math.max(0, Math.min(255, pixels[p] + dither)),
          g: Math.max(0, Math.min(255, pixels[p + 1] + dither)),
          b: Math.max(0, Math.min(255, pixels[p + 2] + dither)),
        };
        let bestColor = rgbList[0];
        let bestDist = Infinity;
        for (const candidate of rgbList) {
          const d = colorDistance(srcRgb, candidate);
          if (d < bestDist) {
            bestDist = d;
            bestColor = candidate;
          }
        }
        pixels[p] = bestColor.r;
        pixels[p + 1] = bestColor.g;
        pixels[p + 2] = bestColor.b;
        pixels[p + 3] = 255;
      } else {
        pixels[p] = 0;
        pixels[p + 1] = 0;
        pixels[p + 2] = 0;
        pixels[p + 3] = 0;
      }
    }
  }

  // Crisp 1px dark pixel outline around opaque sprite body
  for (let y = 0; y < spriteSize; y++) {
    for (let x = 0; x < spriteSize; x++) {
      const idx = y * spriteSize + x;
      if (opaqueGrid[idx] === 1) continue;

      const hasNeighbor =
        (x > 0 && opaqueGrid[idx - 1] === 1) ||
        (x < spriteSize - 1 && opaqueGrid[idx + 1] === 1) ||
        (y > 0 && opaqueGrid[idx - spriteSize] === 1) ||
        (y < spriteSize - 1 && opaqueGrid[idx + spriteSize] === 1);

      if (hasNeighbor) {
        const p = idx * 4;
        pixels[p] = OUTLINE_RGB.r;
        pixels[p + 1] = OUTLINE_RGB.g;
        pixels[p + 2] = OUTLINE_RGB.b;
        pixels[p + 3] = 255;
      }
    }
  }

  spriteCtx.putImageData(spriteData, 0, 0);

  return {
    width: spriteSize,
    height: spriteSize,
    palette: [...hexList, OUTLINE_HEX],
    spriteDataUrl: spriteCanvas.toDataURL('image/png'),
  };
}
