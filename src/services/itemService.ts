import { ItemCutoutResponse, ItemModelResponse, VoxelModelPart } from '../types/itemCapture';

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  if (!header || !base64) {
    throw new Error('Invalid photo data URL.');
  }
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

const CUTOUT_TIMEOUT_MS = 60_000;
const CUTOUT_MAX_DIMENSION = 512;
const CUTOUT_JPEG_QUALITY = 0.8;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode photo for cutout upload.'));
    img.src = src;
  });
}

async function downscaleToJpegBlob(photoDataUrl: string): Promise<Blob> {
  const image = await loadImage(photoDataUrl);
  const srcW = image.naturalWidth || image.width;
  const srcH = image.naturalHeight || image.height;
  if (srcW <= 0 || srcH <= 0) {
    throw new Error('Invalid photo dimensions.');
  }

  const largest = Math.max(srcW, srcH);
  const scale = largest > CUTOUT_MAX_DIMENSION ? CUTOUT_MAX_DIMENSION / largest : 1;
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', CUTOUT_JPEG_QUALITY),
  );
  if (blob) {
    return blob;
  }
  return dataUrlToBlob(canvas.toDataURL('image/jpeg', CUTOUT_JPEG_QUALITY));
}

export async function requestItemCutout(
  photoDataUrl: string,
  originalName: string,
  externalSignal?: AbortSignal,
): Promise<ItemCutoutResponse> {
  const blob = await downscaleToJpegBlob(photoDataUrl);
  const baseName = originalName.trim().replace(/\.[^.]+$/, '').slice(0, 44) || 'item';
  const safeName = `${baseName}.jpg`;

  const formData = new FormData();
  formData.append('photo', blob, safeName);

  const controller = new AbortController();
  let timedOut = false;
  const timerId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, CUTOUT_TIMEOUT_MS);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      window.clearTimeout(timerId);
      throw new DOMException('Cutout canceled.', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const startedAt = performance.now();
  let response: Response;
  try {
    response = await fetch('/api/item/cutout', {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      console.warn(`[item-cutout] timed out after ${Math.round(performance.now() - startedAt)}ms`);
      throw new Error('Cutout timed out after 60s. Tap Retry or Crop.');
    }
    throw err;
  } finally {
    window.clearTimeout(timerId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }

  const elapsedMs = Math.round(performance.now() - startedAt);
  console.log(`[item-cutout] finished in ${elapsedMs}ms`);

  const payload = (await response.json().catch(() => ({}))) as Partial<ItemCutoutResponse> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(payload.error || `Item detection failed (${response.status}).`);
  }

  const rawPolygon = Array.isArray(payload.polygon)
    ? payload.polygon.filter(
        (pt): pt is [number, number] =>
          Array.isArray(pt) &&
          pt.length === 2 &&
          typeof pt[0] === 'number' &&
          typeof pt[1] === 'number' &&
          Number.isFinite(pt[0]) &&
          Number.isFinite(pt[1]),
      )
    : null;

  return {
    itemName: typeof payload.itemName === 'string' ? payload.itemName : 'Room item',
    spot:
      payload.spot === 'wall' ||
      payload.spot === 'table' ||
      payload.spot === 'floor' ||
      payload.spot === 'shelf'
        ? payload.spot
        : 'table',
    box2d:
      Array.isArray(payload.box2d) && payload.box2d.length === 4
        ? (payload.box2d as [number, number, number, number])
        : null,
    polygon: rawPolygon && rawPolygon.length > 0 ? rawPolygon : null,
    maskError: typeof payload.maskError === 'string' ? payload.maskError : undefined,
  };
}

const MAX_MODEL_PARTS = 40;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function toVec3(raw: unknown, min: number, max: number): [number, number, number] | null {
  if (!Array.isArray(raw) || raw.length !== 3) return null;
  const out: number[] = [];
  for (let i = 0; i < 3; i++) {
    const n = raw[i];
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    out.push(Math.max(min, Math.min(max, n)));
  }
  return [out[0], out[1], out[2]];
}

export function sanitizeModelParts(raw: unknown): VoxelModelPart[] {
  if (!Array.isArray(raw)) return [];
  const parts: VoxelModelPart[] = [];
  const limit = Math.min(raw.length, MAX_MODEL_PARTS);
  for (let i = 0; i < limit; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const shape = obj.shape === 'box' || obj.shape === 'cylinder' ? obj.shape : null;
    if (!shape) continue;

    const position = toVec3(obj.position, -10, 10);
    const size = toVec3(obj.size, 0.02, 10);
    const rotation = toVec3(obj.rotation ?? [0, 0, 0], -360, 360);
    const rawColor = typeof obj.color === 'string' ? obj.color.trim() : '';
    const color = HEX_COLOR_RE.test(rawColor) ? rawColor.toUpperCase() : null;
    if (!position || !size || !rotation || !color) continue;

    parts.push({ shape, position, size, rotation, color });
  }
  return parts;
}

export async function requestItemModel(
  photoDataUrl: string,
  originalName: string,
  externalSignal?: AbortSignal,
): Promise<ItemModelResponse> {
  const blob = await downscaleToJpegBlob(photoDataUrl);
  const baseName = originalName.trim().replace(/\.[^.]+$/, '').slice(0, 44) || 'item';
  const safeName = `${baseName}.jpg`;

  const formData = new FormData();
  formData.append('photo', blob, safeName);

  const controller = new AbortController();
  let timedOut = false;
  const timerId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, CUTOUT_TIMEOUT_MS);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      window.clearTimeout(timerId);
      throw new DOMException('Model generation canceled.', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const startedAt = performance.now();
  let response: Response;
  try {
    response = await fetch('/api/item/model', {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      console.warn(`[item-model] timed out after ${Math.round(performance.now() - startedAt)}ms`);
      throw new Error('3D model timed out after 60s. Tap Retry.');
    }
    throw err;
  } finally {
    window.clearTimeout(timerId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }

  console.log(`[item-model] finished in ${Math.round(performance.now() - startedAt)}ms`);

  const payload = (await response.json().catch(() => ({}))) as Partial<ItemModelResponse> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(payload.error || `3D model request failed (${response.status}).`);
  }

  const parts = sanitizeModelParts(payload.parts);
  if (parts.length === 0) {
    throw new Error('No valid 3D parts were returned for this photo.');
  }

  return {
    itemName: typeof payload.itemName === 'string' && payload.itemName.trim()
      ? payload.itemName.trim().slice(0, 48)
      : 'Room item',
    spot:
      payload.spot === 'wall' ||
      payload.spot === 'table' ||
      payload.spot === 'floor' ||
      payload.spot === 'shelf'
        ? payload.spot
        : 'floor',
    parts,
  };
}
