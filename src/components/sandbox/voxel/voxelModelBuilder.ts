import * as THREE from 'three';
import { VoxelModelPart } from '../../../types/itemCapture';

const TARGET_MAX_SIZE = 1.05;
const MAX_PARTS = 40;

export interface BuiltVoxelModel {
  object: THREE.Group;
  partCount: number;
  dispose: () => void;
}

/**
 * Builds a THREE.Group from validated box/cylinder primitive parts,
 * uniformly scales it to fit room scale, centers it on X/Z, and sits its base flush at y = 0.
 */
export function buildModelGroup(parts: VoxelModelPart[]): BuiltVoxelModel {
  const safeParts = parts.slice(0, MAX_PARTS);
  if (safeParts.length === 0) {
    throw new Error('Cannot build 3D model with zero parts.');
  }

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
  const materialCache = new Map<string, THREE.MeshStandardMaterial>();

  const getMaterial = (hex: string): THREE.MeshStandardMaterial => {
    const key = hex.toUpperCase();
    const existing = materialCache.get(key);
    if (existing) return existing;
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(key),
      roughness: 0.72,
      metalness: 0.08,
    });
    materialCache.set(key, mat);
    return mat;
  };

  const innerGroup = new THREE.Group();

  for (const part of safeParts) {
    const geo = part.shape === 'cylinder' ? cylGeo : boxGeo;
    const mesh = new THREE.Mesh(geo, getMaterial(part.color));
    mesh.position.set(part.position[0], part.position[1], part.position[2]);
    mesh.scale.set(part.size[0], part.size[1], part.size[2]);
    mesh.rotation.set(
      THREE.MathUtils.degToRad(part.rotation[0]),
      THREE.MathUtils.degToRad(part.rotation[1]),
      THREE.MathUtils.degToRad(part.rotation[2]),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    innerGroup.add(mesh);
  }

  const outerGroup = new THREE.Group();
  outerGroup.add(innerGroup);

  // Uniformly scale largest dimension to fit room scale
  innerGroup.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(innerGroup);
  const size = new THREE.Vector3();
  initialBox.getSize(size);
  const largest = Math.max(size.x, size.y, size.z, 0.001);
  const uniformScale = TARGET_MAX_SIZE / largest;
  innerGroup.scale.setScalar(uniformScale);

  // Recompute bounds and pivot bottom-center strictly at (0, 0, 0)
  innerGroup.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(innerGroup);
  const center = new THREE.Vector3();
  scaledBox.getCenter(center);
  innerGroup.position.set(-center.x, -scaledBox.min.y, -center.z);

  return {
    object: outerGroup,
    partCount: safeParts.length,
    dispose: () => {
      boxGeo.dispose();
      cylGeo.dispose();
      for (const mat of materialCache.values()) {
        mat.dispose();
      }
      materialCache.clear();
    },
  };
}
