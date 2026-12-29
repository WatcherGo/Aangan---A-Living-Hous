import * as THREE from 'three';
import { VoxelResourceTracker } from './voxelMaterials';
import { VoxelPixelTextureSet } from './voxelPixelTextures';

export interface DisplayShelfSlot {
  id: string;
  key: string;
  hitBox: THREE.Mesh;
  highlight: THREE.Mesh;
  fillerModel: THREE.Group;
  worldPos: THREE.Vector3;
}

export interface RoomDisplayShelfRefs {
  shelfGroup: THREE.Group;
  shelfHitBox: THREE.Mesh;
  slots: DisplayShelfSlot[];
  setPlacementHighlight: (active: boolean, occupiedKeys: Set<string>) => void;
  setEmptySlotFillers: (
    showFillers: boolean,
    occupiedKeys: Set<string>,
    occupiedSlotIds?: Set<string>,
  ) => void;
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
 * Never mounted in the shared Living Room (Hall).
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

  // Materials matching existing room voxel objects for empty cubby fillers
  const terracottaMat = tracker.makeMat('#B85D3B', { roughness: 0.88, map: pxTex.terracotta });
  const soilMat = tracker.makeMat('#473121', { roughness: 0.96, map: pxTex.terracotta });
  const leafBrightMat = tracker.makeMat('#68A84C', { roughness: 0.88, map: pxTex.foliage });
  const leafDarkMat = tracker.makeMat('#3F753B', { roughness: 0.9, map: pxTex.foliage });
  const ivoryCeramicMat = tracker.makeMat('#EFEAE0', { roughness: 0.42 });
  const sageCeramicMat = tracker.makeMat('#7EA289', { roughness: 0.42 });
  const bookRedMat = tracker.makeMat('#B93524', { roughness: 0.9 });
  const bookTealMat = tracker.makeMat('#4C8385', { roughness: 0.9 });
  const bookGoldMat = tracker.makeMat('#D7A43F', { roughness: 0.9 });
  const slateMat = tracker.makeMat('#3A3733', { roughness: 0.86 });
  const chaiMat = tracker.makeMat('#7B4E2D', { roughness: 0.72 });
  const dialAmberMat = tracker.makeMat('#FFCE7A', {
    roughness: 0.45,
    emissive: '#FFAA3B',
    emissiveIntensity: 0.35,
  });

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

  const buildCubbyObjectModel = (slotIndex: number): THREE.Group => {
    const model = new THREE.Group();
    const kind = slotIndex % 9;
    if (kind === 0) {
      // Upright hardcover books + wooden bookend
      addBlock(model, 0.06, 0.24, 0.18, -0.09, 0.12, 0, bookTealMat);
      addBlock(model, 0.055, 0.28, 0.18, -0.025, 0.14, 0, bookRedMat);
      addBlock(model, 0.055, 0.22, 0.18, 0.035, 0.11, 0, bookGoldMat);
      addBlock(model, 0.035, 0.16, 0.16, 0.09, 0.08, 0, walnutMat);
    } else if (kind === 1) {
      // Terracotta mini cactus pot with flower
      addBlock(model, 0.17, 0.13, 0.17, 0, 0.065, 0, terracottaMat);
      addBlock(model, 0.2, 0.04, 0.2, 0, 0.14, 0, terracottaMat);
      addBlock(model, 0.14, 0.03, 0.14, 0, 0.16, 0, soilMat);
      addBlock(model, 0.095, 0.19, 0.095, 0, 0.25, 0, leafDarkMat);
      addBlock(model, 0.065, 0.08, 0.065, 0.07, 0.26, 0, leafBrightMat);
      addBlock(model, 0.055, 0.045, 0.055, 0, 0.36, 0, bookGoldMat);
    } else if (kind === 2) {
      // Miniature vintage walnut table radio
      addBlock(model, 0.29, 0.17, 0.15, 0, 0.085, 0, walnutMat);
      addBlock(model, 0.26, 0.13, 0.022, 0, 0.085, 0.072, shelfBoardMat, false, true);
      for (let i = 0; i < 3; i++) {
        addBlock(model, 0.12, 0.015, 0.014, -0.05, 0.055 + i * 0.03, 0.086, slateMat, false, false);
      }
      addBlock(model, 0.08, 0.036, 0.014, 0.07, 0.11, 0.086, dialAmberMat, false, false);
      addBlock(model, 0.028, 0.028, 0.022, 0.07, 0.055, 0.09, brassMat, false, false);
    } else if (kind === 3) {
      // Ivory ceramic vase with leafy sprig
      addBlock(model, 0.16, 0.2, 0.16, 0, 0.1, 0, ivoryCeramicMat);
      addBlock(model, 0.11, 0.07, 0.11, 0, 0.225, 0, ivoryCeramicMat);
      addBlock(model, 0.13, 0.03, 0.13, 0, 0.265, 0, sageCeramicMat);
      addBlock(model, 0.05, 0.14, 0.05, 0, 0.33, 0, leafDarkMat, false, false);
      addBlock(model, 0.1, 0.06, 0.05, -0.05, 0.35, 0.02, leafBrightMat, false, false);
    } else if (kind === 4) {
      // Ceramic masala chai mug & saucer
      addBlock(model, 0.22, 0.026, 0.22, 0, 0.013, 0, ivoryCeramicMat);
      addBlock(model, 0.14, 0.15, 0.14, 0, 0.095, 0, sageCeramicMat);
      addBlock(model, 0.035, 0.085, 0.045, 0.085, 0.095, 0, sageCeramicMat);
      addBlock(model, 0.1, 0.02, 0.1, 0, 0.172, 0, chaiMat, false, false);
    } else if (kind === 5) {
      // Stacked books topped with brass diya/candle
      addBlock(model, 0.26, 0.055, 0.2, 0, 0.028, 0, bookTealMat);
      addBlock(model, 0.22, 0.045, 0.18, 0.01, 0.078, 0, ivoryCeramicMat);
      addBlock(model, 0.1, 0.08, 0.1, 0, 0.14, 0, brassMat);
      addBlock(model, 0.032, 0.05, 0.032, 0, 0.2, 0, dialAmberMat, false, false);
    } else if (kind === 6) {
      // Potted courtyard fern planter
      addBlock(model, 0.18, 0.14, 0.18, 0, 0.07, 0, terracottaMat);
      addBlock(model, 0.14, 0.03, 0.14, 0, 0.145, 0, soilMat);
      addBlock(model, 0.24, 0.06, 0.07, 0, 0.2, 0, leafBrightMat);
      addBlock(model, 0.07, 0.06, 0.24, 0, 0.22, 0, leafDarkMat);
      addBlock(model, 0.12, 0.12, 0.12, 0, 0.25, 0, leafBrightMat);
    } else if (kind === 7) {
      // Small wooden serving tray + ceramic bowl & spice jar
      addBlock(model, 0.3, 0.026, 0.22, 0, 0.013, 0, walnutMat);
      addBlock(model, 0.12, 0.09, 0.12, -0.06, 0.07, 0, sageCeramicMat);
      addBlock(model, 0.09, 0.13, 0.09, 0.07, 0.09, -0.02, ivoryCeramicMat);
      addBlock(model, 0.1, 0.03, 0.1, 0.07, 0.165, -0.02, terracottaMat);
    } else {
      // Wooden keepsake desk clock with brass rim
      addBlock(model, 0.24, 0.24, 0.09, 0, 0.12, 0, walnutMat);
      addBlock(model, 0.19, 0.19, 0.098, 0, 0.12, 0.004, brassMat, false, true);
      addBlock(model, 0.15, 0.15, 0.104, 0, 0.12, 0.007, ivoryCeramicMat, false, true);
      addBlock(model, 0.02, 0.065, 0.012, 0, 0.145, 0.062, slateMat, false, false);
      addBlock(model, 0.05, 0.018, 0.012, 0.025, 0.12, 0.064, bookRedMat, false, false);
    }
    return model;
  };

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

      const fillerModel = buildCubbyObjectModel(row * 3 + col);
      fillerModel.position.set(localX, localTopY, SLOT_LOCAL_Z);
      fillerModel.visible = false;
      shelfGroup.add(fillerModel);

      slots.push({
        id: `shelf_${row}_${col}`,
        key: makeShelfSlotKey(worldX, worldY, worldZ),
        hitBox,
        highlight,
        fillerModel,
        worldPos: new THREE.Vector3(worldX, worldY, worldZ),
      });
    }
  }

  const setPlacementHighlight = (active: boolean, occupiedKeys: Set<string>) => {
    for (const slot of slots) {
      slot.highlight.visible = active && !occupiedKeys.has(slot.key);
    }
  };

  const setEmptySlotFillers = (
    showFillers: boolean,
    occupiedKeys: Set<string>,
    occupiedSlotIds?: Set<string>,
  ) => {
    for (const slot of slots) {
      const isOccupied =
        occupiedKeys.has(slot.key) || Boolean(occupiedSlotIds?.has(slot.id));
      slot.fillerModel.visible = showFillers && !isOccupied;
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
    setEmptySlotFillers,
  };
}
