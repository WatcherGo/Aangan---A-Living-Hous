import { PetAppearanceParams, PetBehaviorProfile, PetPhoto } from '../types/pet';

export interface LearnBehaviorResponse {
  behavior: PetBehaviorProfile;
  appearance: PetAppearanceParams;
  videoDeleted: boolean;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64Data] = dataUrl.split(',');
  if (!header || !base64Data) {
    throw new Error('Invalid image data URL.');
  }
  const mimeMatch = header.match(/data:([^;]+);base64/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64Data);
  const bytes = new Uint8Array(binary.length);
  try {
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  } finally {
    bytes.fill(0);
  }
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`Server error (${response.status}).`);
  }

  if (!response.ok) {
    const errorMessage =
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      typeof (payload as { error?: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : `Request failed with status ${response.status}.`;
    throw new Error(errorMessage);
  }

  return payload as T;
}

/**
 * Sends 3-4 downscaled photos and the ephemeral video clip to the server-side
 * behavior endpoint. Video is held in memory only and never persisted.
 */
export async function learnPetBehavior(
  photos: PetPhoto[],
  videoBlob: Blob,
  videoMimeType: string,
  durationSeconds?: number,
  signal?: AbortSignal,
): Promise<LearnBehaviorResponse> {
  const formData = new FormData();

  photos.forEach((photo, idx) => {
    const photoBlob = dataUrlToBlob(photo.dataUrl);
    formData.append('photos', photoBlob, `pet_${photo.angle}_${idx}.jpg`);
  });

  const cleanMime = (videoMimeType || videoBlob.type || 'video/webm')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const ext = cleanMime.includes('mp4')
    ? 'mp4'
    : cleanMime.includes('quicktime')
      ? 'mov'
      : 'webm';
  const typedVideo =
    videoBlob.type === cleanMime ? videoBlob : new Blob([videoBlob], { type: cleanMime });
  formData.append('video', typedVideo, `behavior_clip.${ext}`);

  if (typeof durationSeconds === 'number' && Number.isFinite(durationSeconds)) {
    formData.append('durationSeconds', String(Math.max(0, Math.round(durationSeconds * 10) / 10)));
  }

  const response = await fetch('/api/pet/learn-behavior', {
    method: 'POST',
    body: formData,
    signal,
  });

  return parseJsonResponse<LearnBehaviorResponse>(response);
}

