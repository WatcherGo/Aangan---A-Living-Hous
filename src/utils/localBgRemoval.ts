import { cropTransparentPng } from './itemMask';

export interface BgRemovalProgress {
  label: string;
  percent: number | null; // 0..100 when total is known
}

function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Invalid image data URL.');
  }
  const header = dataUrl.slice(0, commaIdx);
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mime = mimeMatch?.[1] || 'image/png';
  const binary = atob(dataUrl.slice(commaIdx + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read cutout image data.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not convert cutout blob to PNG.'));
    reader.readAsDataURL(blob);
  });
}

function formatProgress(key: string, current: number, total: number): BgRemovalProgress {
  const percent =
    Number.isFinite(total) && total > 0
      ? Math.max(0, Math.min(100, Math.round((current / total) * 100)))
      : null;

  if (key.startsWith('fetch:')) {
    return {
      label: percent !== null ? `DOWNLOADING MODEL... ${percent}%` : 'DOWNLOADING MODEL...',
      percent,
    };
  }
  if (key.startsWith('compute:')) {
    return {
      label:
        percent !== null ? `REMOVING BACKGROUND... ${percent}%` : 'REMOVING BACKGROUND...',
      percent,
    };
  }
  return {
    label: percent !== null ? `PROCESSING... ${percent}%` : 'PROCESSING...',
    percent,
  };
}

/**
 * Runs @imgly/background-removal in the browser using the smallest quantized
 * model (isnet_quint8) and tightly crops the transparent PNG to the object.
 */
export async function removeBackgroundLocal(
  photoDataUrl: string,
  onProgress?: (progress: BgRemovalProgress) => void,
): Promise<{ dataUrl: string; width: number; height: number }> {
  onProgress?.({ label: 'LOADING CUTOUT MODEL...', percent: null });

  const { removeBackground } = await import('@imgly/background-removal');
  const inputBlob = dataUrlToBlob(photoDataUrl);

  const startedAt = performance.now();
  const outputBlob = await removeBackground(inputBlob, {
    model: 'isnet_quint8',
    output: {
      format: 'image/png',
      quality: 1,
    },
    progress: (key: string, current: number, total: number) => {
      onProgress?.(formatProgress(key, current, total));
    },
  });
  console.info(
    `[local-cutout] isnet_quint8 took ${Math.round(performance.now() - startedAt)}ms`,
  );

  onProgress?.({ label: 'CROPPING OBJECT...', percent: 100 });
  const rawPngDataUrl = await blobToDataUrl(outputBlob);
  return cropTransparentPng(rawPngDataUrl, { alphaThreshold: 20, padding: 4 });
}
