import * as THREE from 'three';
import { VoxelResourceTracker } from './voxelMaterials';

export interface TvSlideEntry {
  id: string;
  title: string;
  imageUrl: string;
}

export interface TvScreenController {
  texture: THREE.CanvasTexture;
  material: THREE.MeshStandardMaterial;
  setSlideshow: (active: boolean, slides: TvSlideEntry[]) => void;
  update: (elapsedSec: number, lightsOff: boolean, reducedMotion: boolean) => void;
  dispose: () => void;
}

const PIXEL_W = 96;
const PIXEL_H = 54;
const PIXEL_SCALE = 3;
const SCREEN_W = PIXEL_W * PIXEL_SCALE; // 288
const SCREEN_H = PIXEL_H * PIXEL_SCALE; // 162
const SLIDE_DURATION_SEC = 4;

/**
 * Generates a crisp pixel-art scenic sunset/coastal evening TV screen texture
 * with an optional 4-second memory-photo slideshow mode that reuses a single
 * CanvasTexture and disposes temporary images immediately after painting.
 */
export function createVoxelTvScreen(tracker: VoxelResourceTracker): TvScreenController {
  const canvas = document.createElement('canvas');
  canvas.width = SCREEN_W;
  canvas.height = SCREEN_H;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  tracker.textures.push(texture);

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    emissive: '#FFFFFF',
    emissiveMap: texture,
    emissiveIntensity: 0.72,
    roughness: 0.18,
    metalness: 0.06,
  });
  tracker.materials.push(material);

  const skyBands = [
    { y: 0, h: 6, color: '#1E2749' },
    { y: 6, h: 6, color: '#2F3A68' },
    { y: 12, h: 6, color: '#63416B' },
    { y: 18, h: 5, color: '#AD5358' },
    { y: 23, h: 5, color: '#DF7A4E' },
    { y: 28, h: 5, color: '#F2B157' },
    { y: 33, h: 3, color: '#F9D67A' },
  ];

  const stars: [number, number, number][] = [
    [10, 4, 0.0],
    [26, 7, 1.4],
    [43, 3, 2.2],
    [62, 6, 0.8],
    [79, 4, 1.9],
    [88, 9, 3.1],
  ];

  let disposed = false;
  let slideshowActive = false;
  let slides: TvSlideEntry[] = [];
  let slideIndex = 0;
  let slideStartedAtSec = -1;
  let lastElapsedSec = 0;
  let lastDraw = -1;
  let loadToken = 0;
  let pendingImg: HTMLImageElement | null = null;

  const releasePendingImg = () => {
    if (!pendingImg) return;
    pendingImg.onload = null;
    pendingImg.onerror = null;
    pendingImg.src = '';
    pendingImg = null;
  };

  const drawSunsetFrame = (t: number) => {
    if (!ctx) return;
    ctx.save();
    ctx.scale(PIXEL_SCALE, PIXEL_SCALE);

    // 1. Stepped pixel sky bands
    for (const band of skyBands) {
      ctx.fillStyle = band.color;
      ctx.fillRect(0, band.y, PIXEL_W, band.h);
    }

    // 2. Twinkling evening stars in upper sky
    for (const [sx, sy, phase] of stars) {
      const bright = Math.sin(t * 2.2 + phase) > -0.2;
      ctx.fillStyle = bright ? '#FFF5CC' : '#9AA4C7';
      ctx.fillRect(sx, sy, 1, 1);
    }

    // 3. Gently drifting flat pixel clouds
    const cloudOffsetA = Math.floor(t * 1.4) % (PIXEL_W + 24);
    const cxA = ((cloudOffsetA - 18) + (PIXEL_W + 24)) % (PIXEL_W + 24) - 18;
    ctx.fillStyle = '#E89B74';
    ctx.fillRect(cxA, 15, 16, 2);
    ctx.fillRect(cxA + 3, 13, 10, 2);

    const cloudOffsetB = Math.floor(t * 0.9 + 46) % (PIXEL_W + 20);
    const cxB = ((cloudOffsetB - 14) + (PIXEL_W + 20)) % (PIXEL_W + 20) - 14;
    ctx.fillStyle = '#F5BA78';
    ctx.fillRect(cxB, 21, 13, 2);
    ctx.fillRect(cxB + 2, 19, 8, 2);

    // 4. Warm pixel sun right above the horizon
    const sunX = 48;
    const sunY = 30;
    ctx.fillStyle = '#FFF3B8';
    ctx.fillRect(sunX - 5, sunY - 4, 10, 8);
    ctx.fillRect(sunX - 6, sunY - 2, 12, 4);
    ctx.fillRect(sunX - 4, sunY - 5, 8, 2);

    // 5. Distant layered mountain silhouettes
    ctx.fillStyle = '#3B2F4A';
    ctx.fillRect(0, 31, 18, 5);
    ctx.fillRect(4, 28, 12, 3);
    ctx.fillRect(8, 25, 6, 3);
    ctx.fillRect(16, 33, 14, 3);
    ctx.fillRect(66, 32, 30, 4);
    ctx.fillRect(72, 28, 22, 4);
    ctx.fillRect(79, 24, 11, 4);

    // Foreground low headland on left & right framing the water
    ctx.fillStyle = '#221C30';
    ctx.fillRect(0, 33, 26, 3);
    ctx.fillRect(70, 34, 26, 2);

    // 6. Calm evening water surface
    ctx.fillStyle = '#1E2C47';
    ctx.fillRect(0, 36, PIXEL_W, 18);
    ctx.fillStyle = '#2E4368';
    ctx.fillRect(0, 36, PIXEL_W, 5);
    ctx.fillStyle = '#253759';
    ctx.fillRect(0, 41, PIXEL_W, 6);

    // 7. Shimmering sun reflection bars across the water
    const shimmerRows = [
      { y: 37, baseW: 12, color: '#FAD57D' },
      { y: 39, baseW: 10, color: '#F3B45A' },
      { y: 41, baseW: 8, color: '#E4894D' },
      { y: 44, baseW: 6, color: '#F3B45A' },
      { y: 47, baseW: 4, color: '#D9754D' },
      { y: 50, baseW: 3, color: '#BA5C4A' },
    ];
    for (let i = 0; i < shimmerRows.length; i++) {
      const row = shimmerRows[i];
      const sway = Math.round(Math.sin(t * 2.6 + i * 1.1) * 2);
      const w = row.baseW + Math.round(Math.cos(t * 3.1 + i * 1.5));
      ctx.fillStyle = row.color;
      ctx.fillRect(sunX - Math.floor(w / 2) + sway, row.y, Math.max(2, w), 1);
    }

    // 8. Tiny silhouetted boat gently bobbing in the cove
    const boatY = 42 + (Math.sin(t * 2.0) > 0.3 ? 1 : 0);
    ctx.fillStyle = '#151221';
    ctx.fillRect(25, boatY, 7, 2);
    ctx.fillRect(27, boatY - 4, 1, 4);
    ctx.fillStyle = '#EBD9C4';
    ctx.fillRect(28, boatY - 3, 3, 2);

    ctx.restore();
    texture.needsUpdate = true;
  };

  const drawTitleBar = (title: string, index: number, total: number) => {
    if (!ctx) return;
    const barH = 30;
    ctx.fillStyle = 'rgba(22, 20, 17, 0.84)';
    ctx.fillRect(0, SCREEN_H - barH, SCREEN_W, barH);
    ctx.fillStyle = '#F4B41B';
    ctx.fillRect(0, SCREEN_H - barH, SCREEN_W, 2);

    const counterText = `${index + 1}/${total}`;
    ctx.font = 'bold 13px monospace';
    ctx.textBaseline = 'middle';
    const counterWidth = ctx.measureText(counterText).width;
    ctx.fillStyle = '#F4B41B';
    ctx.fillText(counterText, SCREEN_W - counterWidth - 10, SCREEN_H - barH / 2 + 1);

    const maxTitleW = SCREEN_W - counterWidth - 28;
    let label = title.trim() || 'Memory';
    if (ctx.measureText(label).width > maxTitleW) {
      while (label.length > 1 && ctx.measureText(`${label}…`).width > maxTitleW) {
        label = label.slice(0, -1);
      }
      label = `${label}…`;
    }
    ctx.fillStyle = '#F6F2E8';
    ctx.fillText(label, 10, SCREEN_H - barH / 2 + 1);
  };

  const drawEmptySlideshow = () => {
    if (!ctx) return;
    ctx.fillStyle = '#1D1B18';
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    ctx.fillStyle = '#F6F2E8';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('No memory photos yet', SCREEN_W / 2, SCREEN_H / 2);
    ctx.textAlign = 'left';
    texture.needsUpdate = true;
  };

  let hasIdleSlidePainted = false;

  const renderSlide = (index: number, showBar: boolean) => {
    if (!ctx || disposed) return;
    if (slides.length === 0) {
      drawEmptySlideshow();
      return;
    }

    const safeIndex = ((index % slides.length) + slides.length) % slides.length;
    const slide = slides[safeIndex];
    const token = ++loadToken;
    releasePendingImg();

    // Paint clean backdrop immediately while image loads
    ctx.fillStyle = '#191714';
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    if (showBar) {
      drawTitleBar(slide.title, safeIndex, slides.length);
    }
    texture.needsUpdate = true;

    const img = new Image();
    if (/^https?:\/\//i.test(slide.imageUrl)) {
      img.crossOrigin = 'anonymous';
    }
    pendingImg = img;

    img.onload = () => {
      if (disposed || loadToken !== token) {
        img.onload = null;
        img.onerror = null;
        img.src = '';
        return;
      }

      if (ctx) {
        ctx.fillStyle = '#191714';
        ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        if (iw > 0 && ih > 0) {
          const photoAreaH = showBar ? SCREEN_H - 30 : SCREEN_H;
          const scale = showBar
            ? Math.min(SCREEN_W / iw, photoAreaH / ih)
            : Math.max(SCREEN_W / iw, photoAreaH / ih);
          const dw = Math.round(iw * scale);
          const dh = Math.round(ih * scale);
          const dx = Math.round((SCREEN_W - dw) / 2);
          const dy = Math.round((photoAreaH - dh) / 2);
          ctx.drawImage(img, dx, dy, dw, dh);
        }
        if (showBar) {
          drawTitleBar(slide.title, safeIndex, slides.length);
        }
        texture.needsUpdate = true;
      }

      if (!showBar) {
        hasIdleSlidePainted = true;
      }

      // Immediately release decoded HTMLImageElement once painted onto the single reused canvas
      releasePendingImg();
    };

    img.onerror = () => {
      if (loadToken === token) {
        releasePendingImg();
        if (!slideshowActive) {
          hasIdleSlidePainted = false;
          drawSunsetFrame(lastElapsedSec);
        }
      }
    };

    img.src = slide.imageUrl;
  };

  const setSlideshow = (active: boolean, nextSlides: TvSlideEntry[]) => {
    if (disposed) return;
    const prevSignature = slides.map((s) => `${s.id}:${s.imageUrl}:${s.title}`).join('|');
    const nextSignature = nextSlides.map((s) => `${s.id}:${s.imageUrl}:${s.title}`).join('|');
    const wasActive = slideshowActive;
    const signatureChanged = prevSignature !== nextSignature;

    slideshowActive = active;
    slides = nextSlides;

    if (slides.length === 0) {
      hasIdleSlidePainted = false;
      loadToken += 1;
      releasePendingImg();
      slideStartedAtSec = -1;
      if (active) {
        drawEmptySlideshow();
      } else {
        lastDraw = lastElapsedSec;
        drawSunsetFrame(lastElapsedSec);
      }
      return;
    }

    if (!active) {
      slideStartedAtSec = -1;
      if (wasActive || signatureChanged || !hasIdleSlidePainted) {
        slideIndex = 0;
        renderSlide(0, false);
      }
      return;
    }

    if (!wasActive || signatureChanged) {
      if (!wasActive) {
        slideIndex = 0;
        slideStartedAtSec = lastElapsedSec;
      } else {
        slideIndex = slideIndex % slides.length;
      }
      renderSlide(slideIndex, true);
    }
  };

  drawSunsetFrame(0);

  const update = (elapsedSec: number, lightsOff: boolean, reducedMotion: boolean) => {
    if (disposed) return;
    lastElapsedSec = elapsedSec;
    material.emissiveIntensity = slideshowActive ? (lightsOff ? 0.85 : 0.78) : lightsOff ? 0.88 : 0.68;

    if (slideshowActive) {
      if (slides.length === 0) {
        return;
      }
      if (slideStartedAtSec < 0) {
        slideStartedAtSec = elapsedSec;
      }
      if (slides.length > 1 && elapsedSec - slideStartedAtSec >= SLIDE_DURATION_SEC) {
        slideStartedAtSec = elapsedSec;
        slideIndex = (slideIndex + 1) % slides.length;
        renderSlide(slideIndex, true);
      }
      return;
    }

    // Only animate the default sunset preview when no memory images are available
    if (slides.length > 0) {
      return;
    }

    if (reducedMotion) return;
    if (elapsedSec - lastDraw >= 0.25) {
      lastDraw = elapsedSec;
      drawSunsetFrame(elapsedSec);
    }
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    slideshowActive = false;
    slides = [];
    loadToken += 1;
    releasePendingImg();
  };

  return { texture, material, setSlideshow, update, dispose };
}
