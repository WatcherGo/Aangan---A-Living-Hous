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
  let hasTransparency = false;

  // Trim transparent padding so cutouts rest flush on the shelf board;
  // opaque rectangular photos render as framed tabletop memories.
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
          if (alpha < 240) {
            hasTransparency = true;
          }
          if (alpha >= 24) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (hasTransparency && maxX >= minX && maxY >= minY) {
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

  const maxW = hasTransparency ? SHELF_MAX_W : 0.36;
  const maxH = hasTransparency ? SHELF_MAX_H : 0.31;
  const { w, h } = fitBounds(texW, texH, maxW, maxH);

  const texture = new THREE.Texture(textureSource);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  const group = new THREE.Group();
  const extraGeos: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];

  const cutoutGeo = new THREE.PlaneGeometry(w, h);
  const cutoutMat = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: hasTransparency,
    alphaTest: hasTransparency ? 0.2 : 0,
    side: hasTransparency ? THREE.DoubleSide : THREE.FrontSide,
    roughness: hasTransparency ? 0.78 : 0.56,
    metalness: 0.04,
  });
  const cutoutMesh = new THREE.Mesh(cutoutGeo, cutoutMat);

  if (hasTransparency) {
    cutoutMesh.position.set(0, h / 2 + 0.004, 0);
    cutoutMesh.castShadow = true;
    cutoutMesh.receiveShadow = true;
    group.add(cutoutMesh);
  } else {
    const outerW = w + 0.06;
    const outerH = h + 0.06;
    const frameGeo = new THREE.BoxGeometry(outerW, outerH, 0.026);
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#5A3A24',
      roughness: 0.78,
      metalness: 0.06,
    });
    const matGeo = new THREE.BoxGeometry(w + 0.026, h + 0.026, 0.03);
    const matBoardMat = new THREE.MeshStandardMaterial({
      color: '#F6F1E5',
      roughness: 0.9,
      metalness: 0.02,
    });
    const easelGeo = new THREE.BoxGeometry(0.055, outerH * 0.72, 0.018);
    const easelMat = new THREE.MeshStandardMaterial({
      color: '#D4A93E',
      roughness: 0.36,
      metalness: 0.65,
    });
    extraGeos.push(frameGeo, matGeo, easelGeo);
    extraMats.push(frameMat, matBoardMat, easelMat);

    const framePivot = new THREE.Group();
    framePivot.position.set(0, outerH / 2 + 0.004, 0.015);
    framePivot.rotation.x = -0.1;

    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;
    framePivot.add(frameMesh);

    const matMesh = new THREE.Mesh(matGeo, matBoardMat);
    matMesh.receiveShadow = true;
    framePivot.add(matMesh);

    cutoutMesh.position.set(0, 0, 0.017);
    framePivot.add(cutoutMesh);

    const easelMesh = new THREE.Mesh(easelGeo, easelMat);
    easelMesh.position.set(0, -outerH * 0.14, -0.052);
    easelMesh.rotation.x = 0.44;
    easelMesh.castShadow = true;
    framePivot.add(easelMesh);

    group.add(framePivot);
  }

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
      for (const geo of extraGeos) geo.dispose();
      for (const mat of extraMats) mat.dispose();
      hitGeo.dispose();
      hitMat.dispose();
      texture.dispose();
    },
  };
}

/**
 * Builds a tactile, clickable 3D voxel keepsake (trophy, radio, diya, books, etc.) for a shelf slot.
 */
export function buildShelfKeepsakeMesh(
  kind: 'trophy' | 'radio' | 'books' | 'diya' | 'vase' | 'chai' | 'clock' | 'plant' | 'tray',
): BuiltMemoryVisual {
  const group = new THREE.Group();
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const materials: THREE.Material[] = [];

  const makeMat = (
    color: string,
    opts?: { roughness?: number; metalness?: number; emissive?: string; emissiveIntensity?: number },
  ) => {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: opts?.roughness ?? 0.85,
      metalness: opts?.metalness ?? 0.04,
      ...(opts?.emissive
        ? { emissive: opts.emissive, emissiveIntensity: opts.emissiveIntensity ?? 0.3 }
        : {}),
    });
    materials.push(mat);
    return mat;
  };

  const addBlock = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true,
    receiveShadow = true,
  ) => {
    const mesh = new THREE.Mesh(unitBox, mat);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    group.add(mesh);
    return mesh;
  };

  const walnutMat = makeMat('#5A3A24', { roughness: 0.9 });
  const oakMat = makeMat('#9A6B46', { roughness: 0.86 });
  const goldMat = makeMat('#E2B53B', { roughness: 0.32, metalness: 0.65 });
  const brassMat = makeMat('#D4A93E', { roughness: 0.38, metalness: 0.55 });
  const terracottaMat = makeMat('#B85D3B', { roughness: 0.88 });
  const soilMat = makeMat('#473121', { roughness: 0.95 });
  const leafBrightMat = makeMat('#68A84C', { roughness: 0.86 });
  const leafDarkMat = makeMat('#3F753B', { roughness: 0.9 });
  const ivoryMat = makeMat('#EFEAE0', { roughness: 0.45 });
  const sageMat = makeMat('#7EA289', { roughness: 0.45 });
  const redMat = makeMat('#B93524', { roughness: 0.88 });
  const tealMat = makeMat('#4C8385', { roughness: 0.88 });
  const slateMat = makeMat('#3A3733', { roughness: 0.86 });
  const chaiMat = makeMat('#7B4E2D', { roughness: 0.72 });
  const glowMat = makeMat('#FFCE7A', {
    roughness: 0.42,
    emissive: '#FFAA3B',
    emissiveIntensity: 0.42,
  });

  if (kind === 'trophy') {
    // Golden trophy on stepped walnut base with plaque and twin handles
    addBlock(0.22, 0.055, 0.18, 0, 0.028, 0, walnutMat);
    addBlock(0.16, 0.04, 0.14, 0, 0.075, 0, walnutMat);
    addBlock(0.12, 0.028, 0.014, 0, 0.032, 0.092, brassMat, false, false);
    addBlock(0.05, 0.09, 0.05, 0, 0.14, 0, goldMat);
    addBlock(0.11, 0.03, 0.11, 0, 0.195, 0, goldMat);
    addBlock(0.18, 0.14, 0.14, 0, 0.275, 0, goldMat);
    addBlock(0.21, 0.026, 0.16, 0, 0.355, 0, goldMat);
    // Left and right handles
    addBlock(0.035, 0.1, 0.032, -0.115, 0.28, 0, brassMat);
    addBlock(0.035, 0.1, 0.032, 0.115, 0.28, 0, brassMat);
    addBlock(0.035, 0.024, 0.032, -0.095, 0.325, 0, brassMat);
    addBlock(0.035, 0.024, 0.032, 0.095, 0.325, 0, brassMat);
    addBlock(0.035, 0.024, 0.032, -0.095, 0.235, 0, brassMat);
    addBlock(0.035, 0.024, 0.032, 0.095, 0.235, 0, brassMat);
  } else if (kind === 'books') {
    addBlock(0.06, 0.24, 0.18, -0.09, 0.12, 0, tealMat);
    addBlock(0.055, 0.28, 0.18, -0.025, 0.14, 0, redMat);
    addBlock(0.055, 0.22, 0.18, 0.035, 0.11, 0, goldMat);
    addBlock(0.035, 0.16, 0.16, 0.09, 0.08, 0, walnutMat);
  } else if (kind === 'radio') {
    addBlock(0.29, 0.17, 0.15, 0, 0.085, 0, walnutMat);
    addBlock(0.26, 0.13, 0.022, 0, 0.085, 0.072, oakMat, false, true);
    for (let i = 0; i < 3; i++) {
      addBlock(0.12, 0.015, 0.014, -0.05, 0.055 + i * 0.03, 0.086, slateMat, false, false);
    }
    addBlock(0.08, 0.036, 0.014, 0.07, 0.11, 0.086, glowMat, false, false);
    addBlock(0.028, 0.028, 0.022, 0.07, 0.055, 0.09, brassMat, false, false);
  } else if (kind === 'diya') {
    addBlock(0.26, 0.055, 0.2, 0, 0.028, 0, tealMat);
    addBlock(0.22, 0.045, 0.18, 0.01, 0.078, 0, ivoryMat);
    addBlock(0.11, 0.085, 0.11, 0, 0.142, 0, brassMat);
    addBlock(0.036, 0.055, 0.036, 0, 0.208, 0, glowMat, false, false);
  } else if (kind === 'vase') {
    addBlock(0.16, 0.2, 0.16, 0, 0.1, 0, ivoryMat);
    addBlock(0.11, 0.07, 0.11, 0, 0.225, 0, ivoryMat);
    addBlock(0.13, 0.03, 0.13, 0, 0.265, 0, sageMat);
    addBlock(0.05, 0.14, 0.05, 0, 0.33, 0, leafDarkMat, false, false);
    addBlock(0.1, 0.06, 0.05, -0.05, 0.35, 0.02, leafBrightMat, false, false);
    addBlock(0.045, 0.045, 0.045, 0.04, 0.37, 0, goldMat, false, false);
  } else if (kind === 'chai') {
    addBlock(0.22, 0.026, 0.22, 0, 0.013, 0, ivoryMat);
    addBlock(0.14, 0.15, 0.14, 0, 0.095, 0, sageMat);
    addBlock(0.035, 0.085, 0.045, 0.085, 0.095, 0, sageMat);
    addBlock(0.1, 0.02, 0.1, 0, 0.172, 0, chaiMat, false, false);
  } else if (kind === 'clock') {
    addBlock(0.24, 0.24, 0.09, 0, 0.12, 0, walnutMat);
    addBlock(0.19, 0.19, 0.098, 0, 0.12, 0.004, brassMat, false, true);
    addBlock(0.15, 0.15, 0.104, 0, 0.12, 0.007, ivoryMat, false, true);
    addBlock(0.02, 0.065, 0.012, 0, 0.145, 0.062, slateMat, false, false);
    addBlock(0.05, 0.018, 0.012, 0.025, 0.12, 0.064, redMat, false, false);
  } else if (kind === 'plant') {
    addBlock(0.18, 0.14, 0.18, 0, 0.07, 0, terracottaMat);
    addBlock(0.21, 0.036, 0.21, 0, 0.145, 0, terracottaMat);
    addBlock(0.14, 0.03, 0.14, 0, 0.165, 0, soilMat);
    addBlock(0.22, 0.06, 0.07, 0, 0.22, 0, leafBrightMat);
    addBlock(0.07, 0.06, 0.22, 0, 0.24, 0, leafDarkMat);
    addBlock(0.12, 0.12, 0.12, 0, 0.265, 0, leafBrightMat);
  } else {
    // Spice tray + ceramic bowl & spice jar
    addBlock(0.3, 0.026, 0.22, 0, 0.013, 0, walnutMat);
    addBlock(0.12, 0.09, 0.12, -0.06, 0.07, 0, sageMat);
    addBlock(0.09, 0.13, 0.09, 0.07, 0.09, -0.02, ivoryMat);
    addBlock(0.1, 0.03, 0.1, 0.07, 0.165, -0.02, terracottaMat);
  }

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
      unitBox.dispose();
      hitGeo.dispose();
      hitMat.dispose();
      for (const mat of materials) mat.dispose();
    },
  };
}
