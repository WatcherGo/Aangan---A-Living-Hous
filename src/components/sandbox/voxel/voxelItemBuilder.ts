import * as THREE from 'three';
import { ItemSpot } from '../../../types/itemCapture';

const MAX_VOXEL_DIM = 48;
const ALPHA_THRESHOLD = 28;
const FLOOR_TARGET_MAX_SIZE = 1.08;
const WALL_TARGET_MAX_SIZE = 1.22;
const SHELF_TARGET_MAX_SIZE = 0.44;

const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

function computeEdgeDistanceScale(
  xs: number[],
  ys: number[],
  minX: number,
  minY: number,
  cropW: number,
  cropH: number,
): Float32Array {
  const pw = cropW + 2;
  const ph = cropH + 2;
  const INF = 1e6;
  const dist = new Float32Array(pw * ph);

  for (let i = 0; i < xs.length; i++) {
    const gx = xs[i] - minX + 1;
    const gy = ys[i] - minY + 1;
    dist[gy * pw + gx] = INF;
  }

  for (let y = 1; y < ph - 1; y++) {
    for (let x = 1; x < pw - 1; x++) {
      const idx = y * pw + x;
      let d = dist[idx];
      if (d === 0) continue;
      d = Math.min(d, dist[(y - 1) * pw + x] + 3);
      d = Math.min(d, dist[y * pw + (x - 1)] + 3);
      d = Math.min(d, dist[(y - 1) * pw + (x - 1)] + 4);
      d = Math.min(d, dist[(y - 1) * pw + (x + 1)] + 4);
      dist[idx] = d;
    }
  }

  let maxDist = 0;
  for (let y = ph - 2; y >= 1; y--) {
    for (let x = pw - 2; x >= 1; x--) {
      const idx = y * pw + x;
      let d = dist[idx];
      if (d === 0) continue;
      d = Math.min(d, dist[(y + 1) * pw + x] + 3);
      d = Math.min(d, dist[y * pw + (x + 1)] + 3);
      d = Math.min(d, dist[(y + 1) * pw + (x + 1)] + 4);
      d = Math.min(d, dist[(y + 1) * pw + (x - 1)] + 4);
      dist[idx] = d;
      if (d > maxDist) maxDist = d;
    }
  }

  const zScales = new Float32Array(xs.length);
  const invMax = maxDist > 0 ? 1 / maxDist : 1;
  const MIN_Z_SCALE = 0.22;

  for (let i = 0; i < xs.length; i++) {
    const gx = xs[i] - minX + 1;
    const gy = ys[i] - minY + 1;
    const norm = Math.min(1, dist[gy * pw + gx] * invMax);
    const rounded = Math.sqrt(Math.max(0, 1 - (1 - norm) * (1 - norm)));
    zScales[i] = MIN_Z_SCALE + (1 - MIN_Z_SCALE) * rounded;
  }

  return zScales;
}

export interface BuiltVoxelItem {
  mesh: THREE.InstancedMesh;
  voxelCount: number;
  dispose: () => void;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode item PNG for 3D voxels.'));
    img.src = src;
  });
}

/**
 * Converts a transparent cutout PNG into a chunky InstancedMesh voxel prop (max 48px).
 * Floor/table/shelf items are bottom-centered at y=0.
 * Wall items are centered on X/Y with their back flush at z=0 facing +Z.
 */
export async function buildVoxelItemMesh(
  pngDataUrl: string,
  spot: ItemSpot,
  options?: { maxDim?: number; targetSize?: number; roundedDepth?: boolean },
): Promise<BuiltVoxelItem> {
  const image = await loadImage(pngDataUrl);
  const srcW = image.naturalWidth || image.width;
  const srcH = image.naturalHeight || image.height;
  if (srcW <= 0 || srcH <= 0) {
    throw new Error('Item image has invalid dimensions.');
  }

  const maxDim =
    options?.maxDim && Number.isFinite(options.maxDim)
      ? Math.max(8, Math.min(96, Math.round(options.maxDim)))
      : MAX_VOXEL_DIM;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(1, Math.min(maxDim, Math.round(srcW * scale)));
  const h = Math.max(1, Math.min(maxDim, Math.round(srcH * scale)));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.drawImage(image, 0, 0, w, h);

  const pixels = ctx.getImageData(0, 0, w, h).data;
  const xs: number[] = [];
  const ys: number[] = [];
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];

  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const a = pixels[idx + 3];
      if (a < ALPHA_THRESHOLD) continue;
      xs.push(x);
      ys.push(y);
      rs.push(pixels[idx]);
      gs.push(pixels[idx + 1]);
      bs.push(pixels[idx + 2]);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  const count = xs.length;
  if (count === 0) {
    throw new Error('Cutout PNG had no visible pixels.');
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const isWall = spot === 'wall';
  const targetMax =
    options?.targetSize && Number.isFinite(options.targetSize) && options.targetSize > 0
      ? options.targetSize
      : isWall
        ? WALL_TARGET_MAX_SIZE
        : spot === 'shelf'
          ? SHELF_TARGET_MAX_SIZE
          : FLOOR_TARGET_MAX_SIZE;
  const voxelSize = targetMax / Math.max(cropW, cropH);
  // Chunky depth makes the item read as a solid 3D voxel object
  const depth = isWall ? voxelSize * 3.0 : Math.max(voxelSize * 5.0, targetMax * 0.18);

  const geometry = new THREE.BoxGeometry(voxelSize * 1.01, voxelSize * 1.01, depth);
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.78,
    metalness: 0.04,
  });

  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;

  const zScales = options?.roundedDepth && !isWall
    ? computeEdgeDistanceScale(xs, ys, minX, minY, cropW, cropH)
    : null;

  for (let i = 0; i < count; i++) {
    const px = (xs[i] - centerX) * voxelSize;
    const py = isWall
      ? (centerY - ys[i]) * voxelSize
      : (maxY - ys[i] + 0.5) * voxelSize;
    const pz = isWall ? depth * 0.5 : 0;

    if (zScales) {
      _pos.set(px, py, pz);
      _scale.set(1, 1, zScales[i]);
      _matrix.compose(_pos, _quat, _scale);
    } else {
      _matrix.makeTranslation(px, py, pz);
    }
    mesh.setMatrixAt(i, _matrix);

    _color.setRGB(rs[i] / 255, gs[i] / 255, bs[i] / 255, THREE.SRGBColorSpace);
    mesh.setColorAt(i, _color);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }
  mesh.computeBoundingSphere();

  return {
    mesh,
    voxelCount: count,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
