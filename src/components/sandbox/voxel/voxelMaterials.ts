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

  const trackGeometry = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometries.push(geo);
    return geo;
  };

  const trackTexture = <T extends THREE.Texture>(tex: T): T => {
    textures.push(tex);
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
    materials.push(mat);
    return mat;
  };

  const disposeAll = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    geometries.length = 0;
    materials.length = 0;
    textures.length = 0;
  };

  return { geometries, materials, textures, trackGeometry, trackTexture, makeMat, disposeAll };
}
