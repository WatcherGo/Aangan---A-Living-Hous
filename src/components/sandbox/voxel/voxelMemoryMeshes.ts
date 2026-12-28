import * as THREE from 'three';

export interface BuiltMemoryVisual {
  object: THREE.Group;
  dispose: () => void;
}

const FRAME_MAX_W = 0.42;
const FRAME_MAX_H = 0.32;
const SHELF_MAX_W = 0.42;
const SHELF_MAX_H = 0.46;

function loadImageForMesh(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!/^data:/i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if ((img.naturalWidth || img.width) <= 0 || (img.naturalHeight || img.height) <= 0) {
        reject(new Error('Image has invalid dimensions.'));
        return;
      }
      resolve(img);
    };
    img.onerror = () => reject(new Error('Could not load memory image.'));
    img.src = src;
  });
}

function fitBounds(srcW: number, srcH: number, maxW: number, maxH: number): { w: number; h: number } {
  const aspect = srcW / Math.max(srcH, 1);
  let w = maxW;
  let h = w / Math.max(aspect, 0.05);
  if (h > maxH) {
    h = maxH;
    w = h * aspect;
  }
  return { w: Math.max(0.08, w), h: Math.max(0.08, h) };
}

/**
 * Renders the user's real photo directly inside one of the Living Room wall frames.
 */
export async function buildWallFramePhotoMesh(imageUrl: string): Promise<BuiltMemoryVisual> {
  const image = await loadImageForMesh(imageUrl);
  const srcW = image.naturalWidth || image.width;
  const srcH = image.naturalHeight || image.height;
  const { w, h } = fitBounds(srcW, srcH, FRAME_MAX_W, FRAME_MAX_H);

  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  const group = new THREE.Group();

  const photoGeo = new THREE.PlaneGeometry(w, h);
  const photoMat = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.58,
    metalness: 0.02,
  });
  const photoMesh = new THREE.Mesh(photoGeo, photoMat);
  photoMesh.position.set(0, 0, 0.002);
  photoMesh.receiveShadow = true;
  group.add(photoMesh);

  const hitGeo = new THREE.BoxGeometry(0.6, 0.5, 0.16);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const hitBox = new THREE.Mesh(hitGeo, hitMat);
  group.add(hitBox);

  return {
    object: group,
    dispose: () => {
      photoGeo.dispose();
      photoMat.dispose();
      hitGeo.dispose();
      hitMat.dispose();
      texture.dispose();
    },
  };
}

/**
 * Renders a background-removed cutout as a flat upright plane sitting cleanly on a shelf cubby.
 */
export async function buildFlatShelfCutoutMesh(pngUrl: string): Promise<BuiltMemoryVisual> {
  const image = await loadImageForMesh(pngUrl);
  const srcW = image.naturalWidth || image.width;
  const srcH = image.naturalHeight || image.height;

  let textureSource: HTMLImageElement | HTMLCanvasElement = image;
  let texW = srcW;
  let texH = srcH;

  // Trim transparent padding so the cutout rests flush on the wooden shelf board
  try {
    const maxSample = 512;
    const sampleScale = Math.min(1, maxSample / Math.max(srcW, srcH));
    const sw = Math.max(1, Math.round(srcW * sampleScale));
    const sh = Math.max(1, Math.round(srcH * sampleScale));
    const probe = document.createElement('canvas');
    probe.width = sw;
    probe.height = sh;
    const pctx = probe.getContext('2d');
    if (pctx) {
      pctx.drawImage(image, 0, 0, sw, sh);
      const data = pctx.getImageData(0, 0, sw, sh).data;
      let minX = sw;
      let minY = sh;
      let maxX = -1;
      let maxY = -1;
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          const alpha = data[(y * sw + x) * 4 + 3];
          if (alpha >= 24) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX >= minX && maxY >= minY) {
        const cropW = maxX - minX + 1;
        const cropH = maxY - minY + 1;
        const trimmed = document.createElement('canvas');
        trimmed.width = cropW;
        trimmed.height = cropH;
        const tctx = trimmed.getContext('2d');
        if (tctx) {
          tctx.drawImage(probe, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
          textureSource = trimmed;
          texW = cropW;
          texH = cropH;
        }
      }
    }
  } catch {
    // Fallback to untrimmed image if canvas pixel inspection is unavailable
  }

  const { w, h } = fitBounds(texW, texH, SHELF_MAX_W, SHELF_MAX_H);

  const texture = new THREE.Texture(textureSource);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  const group = new THREE.Group();

  const cutoutGeo = new THREE.PlaneGeometry(w, h);
  const cutoutMat = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.2,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.04,
  });
  const cutoutMesh = new THREE.Mesh(cutoutGeo, cutoutMat);
  cutoutMesh.position.set(0, h / 2 + 0.004, 0);
  cutoutMesh.castShadow = true;
  cutoutMesh.receiveShadow = true;
  group.add(cutoutMesh);

  const hitGeo = new THREE.BoxGeometry(0.46, 0.5, 0.36);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const hitBox = new THREE.Mesh(hitGeo, hitMat);
  hitBox.position.set(0, 0.25, 0);
  group.add(hitBox);

  return {
    object: group,
    dispose: () => {
      cutoutGeo.dispose();
      cutoutMat.dispose();
      hitGeo.dispose();
      hitMat.dispose();
      texture.dispose();
    },
  };
}
