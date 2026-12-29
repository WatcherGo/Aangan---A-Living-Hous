import * as THREE from 'three';
import { VoxelResourceTracker } from './voxelMaterials';
import { VoxelPixelTextureSet } from './voxelPixelTextures';

export interface DisplayShelfSlot {
  id: string;
  key: string;
  hitBox: THREE.Mesh;
  highlight: THREE.Mesh;
  worldPos: THREE.Vector3;
}

export interface RoomDisplayShelfRefs {
  shelfGroup: THREE.Group;
  shelfHitBox: THREE.Mesh;
  slots: DisplayShelfSlot[];
  setPlacementHighlight: (active: boolean, occupiedKeys: Set<string>) => void;
}

export function makeShelfSlotKey(x: number, y: number, z: number): string {
  return `${Math.round(x * 100)}_${Math.round(y * 100)}_${Math.round(z * 100)}`;
}

export const SHELF_ORIGIN_X = 0.78;
export const SHELF_ORIGIN_Y = 0.04;
export const SHELF_ORIGIN_Z = -2.84;
export const SHELF_FOCUS_Y = 1.38;

const COLUMN_OFFSETS_X = [-0.54, 0, 0.54] as const;
const TIER_TOP_YS = [0.56, 1.16, 1.76] as const; // local Y top surface of each open shelf board
const SLOT_LOCAL_Z = 0.04;

/**
 * Tall 3x3 heirloom wooden display shelf mounted along the back wall of each personal room.
 * Never mounted in the shared Living Room (Hall). Every item placed in a slot is a real memory.
 */
export function buildRoomDisplayShelf(params: {
  roomGroup: THREE.Group;
  tracker: VoxelResourceTracker;
  unitBox: THREE.BufferGeometry;
  pxTex: VoxelPixelTextureSet;
  hitInvisibleMat: THREE.MeshBasicMaterial;
}): RoomDisplayShelfRefs {
  const { roomGroup, tracker, unitBox, pxTex, hitInvisibleMat } = params;

  const addBlock = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true,
    receiveShadow = true,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(unitBox, mat);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    return mesh;
  };

  const oakFrameMat = tracker.makeMat('#7D5236', { roughness: 0.88, map: pxTex.woodGrain });
  const walnutMat = tracker.makeMat('#5A3A24', { roughness: 0.9, map: pxTex.woodGrain });
  const shelfBoardMat = tracker.makeMat('#9A6B46', { roughness: 0.86, map: pxTex.woodGrain });
  const backPanelMat = tracker.makeMat('#4E3524', { roughness: 0.95, map: pxTex.woodGrain });
  const trimLightMat = tracker.makeMat('#B08358', { roughness: 0.84, map: pxTex.woodGrain });
  const brassMat = tracker.makeMat('#D4A93E', { roughness: 0.38 });

  const highlightMat = tracker.makeMat('#F4B41B', {
    roughness: 0.6,
    emissive: '#F4B41B',
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.42,
  });

  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(SHELF_ORIGIN_X, SHELF_ORIGIN_Y, SHELF_ORIGIN_Z);

  const totalW = 1.76;
  const totalD = 0.56;
  const sideT = 0.08;
  const dividerT = 0.05;
  const boardT = 0.055;

  // Plinth base & stepped crown molding
  addBlock(shelfGroup, totalW + 0.06, 0.08, totalD + 0.04, 0, 0.04, 0.01, walnutMat);
  addBlock(shelfGroup, totalW + 0.08, 0.07, totalD + 0.06, 0, 2.365, 0.01, walnutMat);
  addBlock(shelfGroup, totalW + 0.14, 0.05, totalD + 0.1, 0, 2.425, 0.02, trimLightMat);

  // Outer vertical side uprights
  addBlock(shelfGroup, sideT, 2.28, totalD, -totalW / 2 + sideT / 2, 1.22, 0, oakFrameMat);
  addBlock(shelfGroup, sideT, 2.28, totalD, totalW / 2 - sideT / 2, 1.22, 0, oakFrameMat);

  // Recessed beadboard back panel with subtle vertical seam ribs
  addBlock(shelfGroup, totalW - 0.12, 2.26, 0.05, 0, 1.22, -totalD / 2 + 0.025, backPanelMat);
  for (const rx of [-0.54, -0.27, 0, 0.27, 0.54]) {
    addBlock(shelfGroup, 0.02, 2.2, 0.02, rx, 1.22, -totalD / 2 + 0.055, walnutMat, false, true);
  }

  // Lower closed cabinet doors (keeps bottom balanced & lifts display cubbies cleanly into sightline)
  addBlock(shelfGroup, totalW - 0.16, 0.44, totalD - 0.06, 0, 0.29, -0.02, walnutMat);
  addBlock(shelfGroup, 0.72, 0.36, 0.04, -0.39, 0.29, totalD / 2 - 0.02, shelfBoardMat);
  addBlock(shelfGroup, 0.72, 0.36, 0.04, 0.39, 0.29, totalD / 2 - 0.02, shelfBoardMat);
  // Subtle recessed door bevels + twin brass knobs
  addBlock(shelfGroup, 0.6, 0.24, 0.016, -0.39, 0.29, totalD / 2 + 0.004, trimLightMat, false, true);
  addBlock(shelfGroup, 0.6, 0.24, 0.016, 0.39, 0.29, totalD / 2 + 0.004, trimLightMat, false, true);
  addBlock(shelfGroup, 0.045, 0.045, 0.035, -0.1, 0.3, totalD / 2 + 0.022, brassMat, false, false);
  addBlock(shelfGroup, 0.045, 0.045, 0.035, 0.1, 0.3, totalD / 2 + 0.022, brassMat, false, false);

  // Horizontal open display shelf boards + front edge lip trim
  for (const topY of TIER_TOP_YS) {
    addBlock(shelfGroup, totalW - 0.12, boardT, totalD - 0.04, 0, topY - boardT / 2, 0.01, shelfBoardMat);
    addBlock(shelfGroup, totalW - 0.12, 0.022, 0.022, 0, topY - boardT / 2 + 0.006, totalD / 2 - 0.002, trimLightMat, false, true);
  }

  // Two inner vertical dividers creating 3 x 3 = 9 generous open display cubbies
  for (const dx of [-0.27, 0.27]) {
    addBlock(shelfGroup, dividerT, 1.78, totalD - 0.1, dx, 1.44, -0.02, oakFrameMat);
  }

  // Subtle brass nameplates on front corners of plinth
  addBlock(shelfGroup, 0.14, 0.024, 0.016, 0, 0.04, totalD / 2 + 0.032, brassMat, false, false);

  // Build 9 interactive display slots (row 0 = bottom, row 2 = top)
  const slotHitGeo = tracker.trackGeometry(new THREE.BoxGeometry(0.49, 0.52, 0.44));
  const highlightGeo = tracker.trackGeometry(new THREE.BoxGeometry(0.44, 0.032, 0.36));
  const slots: DisplayShelfSlot[] = [];

  for (let row = 0; row < TIER_TOP_YS.length; row++) {
    const localTopY = TIER_TOP_YS[row];
    for (let col = 0; col < COLUMN_OFFSETS_X.length; col++) {
      const localX = COLUMN_OFFSETS_X[col];
      const worldX = SHELF_ORIGIN_X + localX;
      const worldY = SHELF_ORIGIN_Y + localTopY;
      const worldZ = SHELF_ORIGIN_Z + SLOT_LOCAL_Z;

      const hitBox = new THREE.Mesh(slotHitGeo, hitInvisibleMat);
      hitBox.position.set(localX, localTopY + 0.26, SLOT_LOCAL_Z);
      shelfGroup.add(hitBox);

      const highlight = new THREE.Mesh(highlightGeo, highlightMat);
      highlight.position.set(localX, localTopY + 0.018, SLOT_LOCAL_Z);
      highlight.visible = false;
      shelfGroup.add(highlight);

      slots.push({
        id: `shelf_${row}_${col}`,
        key: makeShelfSlotKey(worldX, worldY, worldZ),
        hitBox,
        highlight,
        worldPos: new THREE.Vector3(worldX, worldY, worldZ),
      });
    }
  }

  const setPlacementHighlight = (active: boolean, occupiedKeys: Set<string>) => {
    for (const slot of slots) {
      slot.highlight.visible = active && !occupiedKeys.has(slot.key);
    }
  };

  const shelfHitBox = new THREE.Mesh(
    tracker.trackGeometry(new THREE.BoxGeometry(totalW + 0.04, 2.38, totalD + 0.06)),
    hitInvisibleMat,
  );
  shelfHitBox.position.set(0, 1.23, 0.02);
  shelfGroup.add(shelfHitBox);

  roomGroup.add(shelfGroup);

  return {
    shelfGroup,
    shelfHitBox,
    slots,
    setPlacementHighlight,
  };
}
