import { CoatStyle } from '../types/customization';
import {
  EnergyStyle,
  IdleHabit,
  PetAppearanceParams,
  PetBehaviorProfile,
  SocialStyle,
} from '../types/pet';

export interface LocalMotionAnalysisResult {
  behavior: PetBehaviorProfile;
  appearance: PetAppearanceParams;
  motionScore: number;
}

const SAMPLE_SIZE = 64;
const MAX_FRAME_SAMPLES = 10;

const COAT_ANCHORS: { style: CoatStyle; rgb: [number, number, number] }[] = [
  { style: 'apricot', rgb: [212, 138, 69] },
  { style: 'cream', rgb: [232, 221, 200] },
  { style: 'cocoa', rgb: [110, 74, 48] },
  { style: 'tuxedo', rgb: [48, 45, 42] },
  { style: 'dalmatian', rgb: [238, 236, 232] },
];

/**
 * Safely reads video duration from an in-memory File/Blob and releases its
 * temporary object URL and video element inside a finally block.
 */
export async function probeVideoDuration(blob: Blob): Promise<number> {
  const tempUrl = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  video.playsInline = true;

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        reject(new Error('Timed out reading video metadata.'));
      }, 6000);

      video.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('Could not read video file metadata.'));
      };
      video.src = tempUrl;
    });

    return Number.isFinite(video.duration) ? video.duration : 0;
  } finally {
    video.onloadedmetadata = null;
    video.onerror = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(tempUrl);
  }
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to load reference photo.'));
    img.src = src;
  });
}

async function extractDominantCoat(frontPhotoDataUrl: string): Promise<{
  coatColors: string[];
  coatStyle: CoatStyle;
  primaryRgb: [number, number, number];
}> {
  const fallbackPalette = ['#D48A45', '#B96F31', '#F0E4CE', '#3A3530'];
  try {
    const img = await loadImageElement(frontPhotoDataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 48;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return {
        coatColors: fallbackPalette,
        coatStyle: 'apricot',
        primaryRgb: [212, 138, 69],
      };
    }

    ctx.drawImage(img, 0, 0, 48, 48);
    const pixels = ctx.getImageData(0, 0, 48, 48).data;

    // Group center-weighted pixels into coarse 32-level color buckets to estimate fur tones
    const buckets = new Map<string, { r: number; g: number; b: number; weight: number }>();
    let brightCount = 0;
    let darkCount = 0;
    let totalSamples = 0;

    for (let y = 8; y < 40; y++) {
      for (let x = 8; x < 40; x++) {
        const idx = (y * 48 + x) * 4;
        const r = pixels[idx];
        const g = pixels[idx + 1];
        const b = pixels[idx + 2];
        const a = pixels[idx + 3];
        if (a < 180) continue;

        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum > 205) brightCount++;
        if (lum < 70) darkCount++;
        totalSamples++;

        const distFromCenter = Math.hypot(x - 24, y - 24);
        const weight = Math.max(0.25, 1.4 - distFromCenter / 24);
        const key = `${Math.floor(r / 32)}-${Math.floor(g / 32)}-${Math.floor(b / 32)}`;
        const prev = buckets.get(key);
        if (prev) {
          prev.r += r * weight;
          prev.g += g * weight;
          prev.b += b * weight;
          prev.weight += weight;
        } else {
          buckets.set(key, { r: r * weight, g: g * weight, b: b * weight, weight });
        }
      }
    }

    const sorted = Array.from(buckets.values())
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 5)
      .map((b) => ({
        rgb: [b.r / b.weight, b.g / b.weight, b.b / b.weight] as [number, number, number],
      }));

    if (sorted.length === 0) {
      return {
        coatColors: fallbackPalette,
        coatStyle: 'apricot',
        primaryRgb: [212, 138, 69],
      };
    }

    const coatColors = sorted.map((s) => rgbToHex(s.rgb[0], s.rgb[1], s.rgb[2]));
    while (coatColors.length < 4) {
      coatColors.push(fallbackPalette[coatColors.length % fallbackPalette.length]);
    }

    const primaryRgb = sorted[0].rgb;
    let bestCoat: CoatStyle = 'apricot';
    let bestDist = Number.POSITIVE_INFINITY;
    for (const anchor of COAT_ANCHORS) {
      const dist = colorDistance(primaryRgb, anchor.rgb);
      if (dist < bestDist) {
        bestDist = dist;
        bestCoat = anchor.style;
      }
    }

    // Distinguish high-contrast light/dark coats
    if (totalSamples > 0) {
      const brightRatio = brightCount / totalSamples;
      const darkRatio = darkCount / totalSamples;
      if (brightRatio > 0.35 && darkRatio > 0.14) {
        bestCoat = 'dalmatian';
      } else if (darkRatio > 0.42 && brightRatio > 0.16) {
        bestCoat = 'tuxedo';
      }
    }

    return { coatColors: coatColors.slice(0, 5), coatStyle: bestCoat, primaryRgb };
  } catch {
    return {
      coatColors: fallbackPalette,
      coatStyle: 'apricot',
      primaryRgb: [212, 138, 69],
    };
  }
}

async function seekVideo(video: HTMLVideoElement, targetTime: number): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      resolve();
    }, 2500);

    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Failed seeking video frame.'));
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };

    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    try {
      video.currentTime = Math.max(0, targetTime);
    } catch {
      cleanup();
      resolve();
    }
  });
}

async function computeFrameMotionMetrics(
  blob: Blob,
  hintedDuration: number,
): Promise<{
  meanDiff: number;
  peakDiff: number;
  burstVariance: number;
  stillRatio: number;
}> {
  const tempUrl = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  const frameBuffer = document.createElement('canvas');
  frameBuffer.width = SAMPLE_SIZE;
  frameBuffer.height = SAMPLE_SIZE;
  const ctx = frameBuffer.getContext('2d', { willReadFrequently: true });

  let previousLuma: Uint8Array | null = null;
  const diffs: number[] = [];

  try {
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable for motion analysis.');
    }

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        reject(new Error('Timed out loading video for local motion analysis.'));
      }, 8000);
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Video decoding failed during local motion analysis.'));
      };
      video.src = tempUrl;
    });

    const duration =
      Number.isFinite(video.duration) && video.duration > 0.4
        ? video.duration
        : Math.max(1, hintedDuration);

    const sampleCount = Math.max(4, Math.min(MAX_FRAME_SAMPLES, Math.round(duration / 2) + 2));
    const currentLuma = new Uint8Array(SAMPLE_SIZE * SAMPLE_SIZE);

    for (let i = 0; i < sampleCount; i++) {
      const ratio = sampleCount === 1 ? 0 : i / (sampleCount - 1);
      const t = Math.min(duration - 0.05, Math.max(0.02, ratio * duration * 0.96));
      await seekVideo(video, t);

      ctx.drawImage(video, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
      const rgba = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;

      for (let p = 0; p < currentLuma.length; p++) {
        const idx = p * 4;
        currentLuma[p] = Math.round(
          rgba[idx] * 0.299 + rgba[idx + 1] * 0.587 + rgba[idx + 2] * 0.114,
        );
      }

      if (previousLuma) {
        let sumAbsDiff = 0;
        for (let p = 0; p < currentLuma.length; p++) {
          sumAbsDiff += Math.abs(currentLuma[p] - previousLuma[p]);
        }
        diffs.push(sumAbsDiff / (currentLuma.length * 255));
      } else {
        previousLuma = new Uint8Array(currentLuma.length);
      }

      previousLuma.set(currentLuma);
    }

    currentLuma.fill(0);
    if (diffs.length === 0) {
      return { meanDiff: 0.08, peakDiff: 0.12, burstVariance: 0.01, stillRatio: 0.35 };
    }

    const meanDiff = diffs.reduce((acc, v) => acc + v, 0) / diffs.length;
    const peakDiff = Math.max(...diffs);
    const variance =
      diffs.reduce((acc, v) => acc + (v - meanDiff) * (v - meanDiff), 0) / diffs.length;
    const stillRatio = diffs.filter((v) => v < 0.045).length / diffs.length;

    return { meanDiff, peakDiff, burstVariance: Math.sqrt(variance), stillRatio };
  } finally {
    if (previousLuma) previousLuma.fill(0);
    video.onloadeddata = null;
    video.onerror = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(tempUrl);
  }
}

/**
 * Pure client-side frame-difference motion fallback.
 * Computes genuine energy/activity metrics from the in-memory video frames and
 * dominant coat tones from the resized front photo, releasing all media inside finally.
 */
export async function analyzeVideoMotionFallback(
  frontPhotoDataUrl: string,
  videoBlob: Blob,
  hintedDuration: number,
): Promise<LocalMotionAnalysisResult> {
  const [coatResult, motion] = await Promise.all([
    extractDominantCoat(frontPhotoDataUrl),
    computeFrameMotionMetrics(videoBlob, hintedDuration),
  ]);

  // Typical handheld pet clips yield mean luminance diffs between ~0.015 (still) and ~0.22 (active)
  const normalizedEnergy = Math.max(
    0.1,
    Math.min(0.96, Number(((motion.meanDiff - 0.01) / 0.18).toFixed(2))),
  );

  let energyStyle: EnergyStyle;
  if (normalizedEnergy >= 0.72 || motion.peakDiff >= 0.24) {
    energyStyle = 'zoomies';
  } else if (normalizedEnergy >= 0.44) {
    energyStyle = 'balanced';
  } else if (motion.stillRatio >= 0.65 || normalizedEnergy < 0.24) {
    energyStyle = 'sleepy';
  } else {
    energyStyle = 'chill';
  }

  let socialStyle: SocialStyle;
  if (energyStyle === 'zoomies') {
    socialStyle = 'bold';
  } else if (motion.burstVariance > 0.05) {
    socialStyle = 'curious';
  } else if (energyStyle === 'sleepy') {
    socialStyle = 'gentle';
  } else {
    socialStyle = 'curious';
  }

  let idleHabit: IdleHabit;
  if (energyStyle === 'sleepy') {
    idleHabit = 'curled_nap';
  } else if (energyStyle === 'chill') {
    idleHabit = 'window_watch';
  } else if (motion.burstVariance > 0.065) {
    idleHabit = 'sit_alert';
  } else {
    idleHabit = 'wander';
  }

  const signatureQuirks: string[] = [];
  if (energyStyle === 'zoomies' || motion.peakDiff >= 0.2) {
    signatureQuirks.push('quick_bounce', 'happy_spin');
  } else if (energyStyle === 'sleepy') {
    signatureQuirks.push('tail_wag');
  } else {
    signatureQuirks.push('head_tilt', 'tail_wag');
  }
  if (!signatureQuirks.includes('tail_wag')) {
    signatureQuirks.push('tail_wag');
  }

  const appearance: PetAppearanceParams = {
    coat: coatResult.coatStyle,
    ears: energyStyle === 'zoomies' ? 'pointy' : energyStyle === 'sleepy' ? 'long' : 'floppy',
    tail: energyStyle === 'zoomies' ? 'curly' : energyStyle === 'sleepy' ? 'stubby' : 'curved',
    collar: 'red',
    size: normalizedEnergy > 0.7 ? 'small' : 'medium',
    voice: normalizedEnergy > 0.7 ? 'puppy' : 'medium',
  };

  const personalitySummary =
    `Measured ${Math.round(normalizedEnergy * 100)}% clip motion locally: ` +
    `${energyStyle} ${socialStyle} companion with a ${coatResult.coatStyle} coat.`;

  const behavior: PetBehaviorProfile = {
    species: 'Companion dog',
    coatColors: coatResult.coatColors,
    markings: `${coatResult.coatStyle} coat tones sampled from front photo`,
    energyLevel: normalizedEnergy,
    energyStyle,
    socialStyle,
    idleHabit,
    signatureQuirks: signatureQuirks.slice(0, 4),
    personalitySummary,
    learnedAtIso: new Date().toISOString(),
    analysisSource: 'local-motion',
  };

  return {
    behavior,
    appearance,
    motionScore: normalizedEnergy,
  };
}
