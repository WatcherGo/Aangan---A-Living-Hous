import { ItemCutoutResponse } from '../types/itemCapture';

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

const CUTOUT_TIMEOUT_MS = 30_000;

export async function requestItemCutout(
  photoDataUrl: string,
  originalName: string,
  externalSignal?: AbortSignal,
): Promise<ItemCutoutResponse> {
  const blob = dataUrlToBlob(photoDataUrl);
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
  const safeName = originalName.trim().slice(0, 48) || `item.${ext}`;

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

  let response: Response;
  try {
    response = await fetch('/api/item/cutout', {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new Error('Cutout timed out after 30s. Tap Retry or Crop.');
    }
    throw err;
  } finally {
    window.clearTimeout(timerId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }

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
