import * as THREE from 'three';

export interface VoxelResourceTracker {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
  trackGeometry: <T extends THREE.BufferGeometry>(geo: T) => T;
  trackTexture: <T extends THREE.Texture>(tex: T) => T;
  makeMat: (
    color: THREE.ColorRepresentation,
    options?: {
      roughness?: number;
      emissive?: THREE.ColorRepresentation;
      emissiveIntensity?: number;
      transparent?: boolean;
      opacity?: number;
      map?: THREE.Texture;
    },
  ) => THREE.MeshStandardMaterial;
  disposeAll: () => void;
}

export function createVoxelResourceTracker(): VoxelResourceTracker {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const geoSet = new Set<THREE.BufferGeometry>();
  const matSet = new Set<THREE.Material>();
  const texSet = new Set<THREE.Texture>();

  const trackGeometry = <T extends THREE.BufferGeometry>(geo: T): T => {
    if (!geoSet.has(geo)) {
      geoSet.add(geo);
      geometries.push(geo);
    }
    return geo;
  };

  const trackTexture = <T extends THREE.Texture>(tex: T): T => {
    if (!texSet.has(tex)) {
      texSet.add(tex);
      textures.push(tex);
    }
    return tex;
  };

  const makeMat = (
    color: THREE.ColorRepresentation,
    options?: {
      roughness?: number;
      emissive?: THREE.ColorRepresentation;
      emissiveIntensity?: number;
      transparent?: boolean;
      opacity?: number;
      map?: THREE.Texture;
    },
  ): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: options?.roughness ?? 0.9,
      metalness: 0,
      flatShading: true,
      emissive: options?.emissive ?? 0x000000,
      emissiveIntensity: options?.emissiveIntensity ?? 0,
      transparent: options?.transparent ?? false,
      opacity: options?.opacity ?? 1,
      map: options?.map ?? null,
    });
    if (!matSet.has(mat)) {
      matSet.add(mat);
      materials.push(mat);
    }
    return mat;
  };

  const disposeAll = () => {
    new Set(geometries).forEach((g) => g.dispose());
    new Set(materials).forEach((m) => m.dispose());
    new Set(textures).forEach((t) => t.dispose());
    geometries.length = 0;
    materials.length = 0;
    textures.length = 0;
    geoSet.clear();
    matSet.clear();
    texSet.clear();
  };

  return { geometries, materials, textures, trackGeometry, trackTexture, makeMat, disposeAll };
}

let cachedSoftwareWebGl: boolean | null = null;

/**
 * Probes WebGL2 once per session (immediately releasing the probe context)
 * so switching rooms never allocates throwaway probe contexts.
 */
export function isSoftwareWebGlRenderer(): boolean {
  if (cachedSoftwareWebGl !== null) {
    return cachedSoftwareWebGl;
  }
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') as WebGL2RenderingContext | null;
    if (!gl) {
      cachedSoftwareWebGl = true;
      return true;
    }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareWebGl = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
    return cachedSoftwareWebGl;
  } catch {
    cachedSoftwareWebGl = true;
    return true;
  }
}

export function isPhoneDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const uaPhone = /Android.*Mobile|iPhone|iPod|Windows Phone|BlackBerry|Mobile/i.test(ua);
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const minDim = Math.min(window.innerWidth, window.innerHeight);
  return uaPhone || (coarsePointer && minDim <= 640) || window.innerWidth <= 640;
}

export function getTargetPixelRatio(isSoftwareGl: boolean, isPhone = isPhoneDevice()): number {
  if (isSoftwareGl) return 1;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  return Math.min(dpr, isPhone ? 1.5 : 2);
}

let activeRenderer: THREE.WebGLRenderer | null = null;

export function releaseAndDisposeRenderer(renderer: THREE.WebGLRenderer | null | undefined): void {
  if (!renderer) return;
  if (activeRenderer === renderer) {
    activeRenderer = null;
  }
  try {
    const gl = renderer.getContext();
    const alreadyLost = Boolean(gl?.isContextLost());
    renderer.dispose();
    if (!alreadyLost) {
      renderer.forceContextLoss();
    }
  } catch {
    try {
      renderer.dispose();
    } catch {
      // Ignore cleanup errors on already-lost contexts
    }
  }
  const dom = renderer.domElement;
  if (dom.parentNode) {
    dom.parentNode.removeChild(dom);
  }
}

/**
 * Ensures at most one active WebGLRenderer / WebGL context exists across room switches.
 */
export function claimSingleWebGLRenderer(renderer: THREE.WebGLRenderer): void {
  if (activeRenderer && activeRenderer !== renderer) {
    releaseAndDisposeRenderer(activeRenderer);
  }
  activeRenderer = renderer;
}
