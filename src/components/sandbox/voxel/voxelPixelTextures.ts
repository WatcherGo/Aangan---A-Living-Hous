import * as THREE from 'three';
import { VoxelResourceTracker } from './voxelMaterials';

export interface VoxelPixelTextureSet {
  furCoat: THREE.CanvasTexture;
  woodGrain: THREE.CanvasTexture;
  wallPlaster: THREE.CanvasTexture;
  wovenFabric: THREE.CanvasTexture;
  terracotta: THREE.CanvasTexture;
  foliage: THREE.CanvasTexture;
}

function makeNearestTexture(
  tracker: VoxelResourceTracker,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    draw(ctx, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.needsUpdate = true;
  return tracker.trackTexture(texture);
}

const pixelTexturesByTracker = new WeakMap<VoxelResourceTracker, VoxelPixelTextureSet>();

/**
 * Generates high-contrast neutral tint CanvasTextures with NearestFilter so every
 * voxel keeps crisp razor-sharp pixel surface detail while honoring live theme colors.
 * Cached per tracker so room furniture and pets share the same GPU textures.
 */
export function createVoxelPixelTextures(tracker: VoxelResourceTracker): VoxelPixelTextureSet {
  const cached = pixelTexturesByTracker.get(tracker);
  if (cached) {
    return cached;
  }
  // 16x16 subtle fur tuft & dither grain (bright neutral so live coat colors stay vivid)
  const furCoat = makeNearestTexture(tracker, 16, (ctx, size) => {
    ctx.fillStyle = '#FAFAFA';
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const hash = (x * 19 + y * 37 + x * y * 7) % 17;
        if (hash === 0 || hash === 1) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(x, y, 1, 1);
        } else if (hash === 5 || hash === 11) {
          ctx.fillStyle = '#EAEAEA';
          ctx.fillRect(x, y, 1, 1);
        } else if (hash === 14 && (x + y) % 2 === 0) {
          ctx.fillStyle = '#E0E0E0';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  });

  // 16x16 crisp wood plank grain with subtle edge highlight & grain lines
  const woodGrain = makeNearestTexture(tracker, 16, (ctx, size) => {
    ctx.fillStyle = '#F7F7F7';
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, 1);
    ctx.fillRect(0, 8, size, 1);

    ctx.fillStyle = '#EAEAEA';
    ctx.fillRect(0, 3, 9, 1);
    ctx.fillRect(11, 4, 5, 1);
    ctx.fillRect(2, 11, 10, 1);
    ctx.fillRect(13, 12, 3, 1);

    ctx.fillStyle = '#DFDFDF';
    ctx.fillRect(0, 7, size, 1);
    ctx.fillRect(0, 15, size, 1);
    ctx.fillRect(6, 2, 2, 2);
    ctx.fillRect(11, 10, 2, 1);
  });

  // 16x16 subtle plaster stipple with delicate architectural pixel grid
  const wallPlaster = makeNearestTexture(
    tracker,
    16,
    (ctx, size) => {
      ctx.fillStyle = '#FCFCFC';
      ctx.fillRect(0, 0, size, size);

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const n = (x * 13 + y * 29) % 19;
          if (n === 3) {
            ctx.fillStyle = '#F1F1F1';
            ctx.fillRect(x, y, 1, 1);
          } else if (n === 9) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      ctx.fillStyle = '#ECECEC';
      ctx.fillRect(0, 15, size, 1);
    },
    4,
    2,
  );

  // 16x16 woven pixel cross-hatch for rugs, curtains & cozy bedding
  const wovenFabric = makeNearestTexture(
    tracker,
    16,
    (ctx, size) => {
      ctx.fillStyle = '#F5F5F5';
      ctx.fillRect(0, 0, size, size);

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if ((x + y) % 2 === 0) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(x, y, 1, 1);
          } else if (x % 4 === 0 || y % 4 === 0) {
            ctx.fillStyle = '#E4E4E4';
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
    },
    2,
    2,
  );

  // 16x16 speckled clay / ceramic pixel glaze
  const terracotta = makeNearestTexture(tracker, 16, (ctx, size) => {
    ctx.fillStyle = '#F6F6F6';
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const p = (x * 23 + y * 41) % 13;
        if (p === 2) {
          ctx.fillStyle = '#E2E2E2';
          ctx.fillRect(x, y, 1, 1);
        } else if (p === 7) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  });

  // 16x16 crisp leaf vein & dither foliage pattern
  const foliage = makeNearestTexture(tracker, 16, (ctx, size) => {
    ctx.fillStyle = '#F2F2F2';
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < size; i++) {
      ctx.fillRect(i, i, 1, 1);
      if (i % 3 === 0) {
        ctx.fillRect(i, Math.max(0, i - 2), 1, 1);
        ctx.fillRect(Math.max(0, i - 2), i, 1, 1);
      }
    }
    ctx.fillStyle = '#DFDFDF';
    for (let y = 0; y < size; y += 2) {
      for (let x = (y / 2) % 2; x < size; x += 4) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  const result: VoxelPixelTextureSet = {
    furCoat,
    woodGrain,
    wallPlaster,
    wovenFabric,
    terracotta,
    foliage,
  };
  pixelTexturesByTracker.set(tracker, result);
  return result;
}
