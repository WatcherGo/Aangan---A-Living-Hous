import * as THREE from 'three';
import { VoxelResourceTracker } from './voxelMaterials';
import { VoxelPixelTextureSet } from './voxelPixelTextures';
import { createVoxelTvScreen, TvSlideEntry } from './voxelTvScreen';

export interface LivingRoomDetailsOptions {
  roomGroup: THREE.Group;
  outsideGroup: THREE.Group;
  lampTableGroup: THREE.Group;
  plantGroup: THREE.Group;
  tracker: VoxelResourceTracker;
  unitBox: THREE.BoxGeometry;
  pxTex: VoxelPixelTextureSet;
  curtainMat: THREE.MeshStandardMaterial;
  curtainFoldMat: THREE.MeshStandardMaterial;
  sofaMainMat: THREE.MeshStandardMaterial;
  sofaPillowMat: THREE.MeshStandardMaterial;
  sofaAccentMat: THREE.MeshStandardMaterial;
}

export interface LivingRoomDetailsState {
  phoneRinging?: boolean;
  phoneRingingActive?: boolean;
  radioPlaying?: boolean;
}

export interface LivingRoomDetailsController {
  update: (
    elapsedSec: number,
    lightsOff: boolean,
    reducedMotion: boolean,
    state?: LivingRoomDetailsState,
  ) => void;
  setTvSlideshow: (active: boolean, slides: TvSlideEntry[]) => void;
  disposeTvSlideshow: () => void;
  phoneHitBox: THREE.Mesh;
  tvHitBox: THREE.Mesh;
  radioHitBox: THREE.Mesh;
  wallArtHitBox: THREE.Mesh;
}

function makeMetalMat(
  tracker: VoxelResourceTracker,
  color: THREE.ColorRepresentation,
  roughness = 0.28,
  metalness = 0.78,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: true,
  });
  tracker.materials.push(mat);
  return mat;
}

/**
 * Builds the Main Hall (Living Room ONLY):
 * - Acoustic wood-slat TV wall with wall-mounted flat-screen smart TV & animated screen
 * - Mid-century walnut TV credenza with soundbar, set-top box, vintage radio, candle & ivy
 * - Floating display shelf above TV and framed gallery pair above sofa
 * - Wooden & upholstered 3-seater sofa/diwan + low coffee table with tea tray & remote
 * - Angled hall accent armchair, woven pouf & small brass coaster table facing the TV
 * - Wainscoting, crown trim, radiator & exterior flower box, real-time analog wall clock
 */
export function buildLivingRoomDetails(
  opts: LivingRoomDetailsOptions,
): LivingRoomDetailsController {
  const {
    roomGroup,
    outsideGroup,
    lampTableGroup,
    plantGroup,
    tracker,
    unitBox,
    pxTex,
    curtainMat,
    curtainFoldMat,
    sofaMainMat,
    sofaPillowMat,
    sofaAccentMat,
  } = opts;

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

  // Distinct PBR roughness & metalness palette for realistic material separation
  const darkWalnut = tracker.makeMat('#523622', { roughness: 0.72, map: pxTex.woodGrain });
  const warmOak = tracker.makeMat('#9B6B46', { roughness: 0.8, map: pxTex.woodGrain });
  const honeyWood = tracker.makeMat('#BD8D62', { roughness: 0.78, map: pxTex.woodGrain });
  const wainsMat = tracker.makeMat('#DFD7C4', { roughness: 0.94, map: pxTex.wallPlaster });
  const creamMat = tracker.makeMat('#F6F1E5', { roughness: 0.88, map: pxTex.wallPlaster });
  const ivoryCeramic = tracker.makeMat('#EFEAE0', { roughness: 0.34 });
  const sageCeramic = tracker.makeMat('#7EA289', { roughness: 0.36 });
  const slateMat = tracker.makeMat('#3A3733', { roughness: 0.86 });
  const charcoalFelt = tracker.makeMat('#282624', { roughness: 0.95 });
  const cordMat = tracker.makeMat('#2B2927', { roughness: 0.75 });
  const fabricLinen = tracker.makeMat('#DFD4BE', { roughness: 0.95, map: pxTex.wovenFabric });
  const fabricTerracotta = tracker.makeMat('#C4674E', { roughness: 0.93, map: pxTex.wovenFabric });
  const fabricTeal = tracker.makeMat('#4C8385', { roughness: 0.93, map: pxTex.wovenFabric });
  const fabricMustard = tracker.makeMat('#D7A43F', { roughness: 0.93, map: pxTex.wovenFabric });
  const juteMat = tracker.makeMat('#B8976B', { roughness: 0.96, map: pxTex.wovenFabric });
  const leafBright = tracker.makeMat('#6BAE4E', { roughness: 0.86, map: pxTex.foliage });
  const leafDeep = tracker.makeMat('#3F753B', { roughness: 0.88, map: pxTex.foliage });
  const terracottaMat = tracker.makeMat('#B85D3B', { roughness: 0.88, map: pxTex.terracotta });
  const soilMat = tracker.makeMat('#473121', { roughness: 0.96, map: pxTex.terracotta });

  // Metallic hardware & TV bezel finishes
  const brassMat = makeMetalMat(tracker, '#D8B05A', 0.26, 0.84);
  const darkIronMat = makeMetalMat(tracker, '#43413D', 0.42, 0.65);
  const tvBezelMat = makeMetalMat(tracker, '#1E1F24', 0.32, 0.42);
  const soundbarGrilleMat = makeMetalMat(tracker, '#2D2E32', 0.65, 0.28);

  const dialAmberMat = tracker.makeMat('#FFCE7A', {
    roughness: 0.4,
    emissive: '#FFAA3B',
    emissiveIntensity: 0.55,
  });
  const tvLedMat = tracker.makeMat('#6BF2A8', {
    roughness: 0.3,
    emissive: '#3BE389',
    emissiveIntensity: 1.2,
  });
  const flameMat = tracker.makeMat('#FFF3BE', {
    roughness: 0.3,
    emissive: '#FF9E33',
    emissiveIntensity: 1.4,
  });
  const redSecondMat = tracker.makeMat('#C23B2B', { roughness: 0.45 });
  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: '#DDF2FF',
    roughness: 0.12,
    metalness: 0.08,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  tracker.materials.push(windowGlassMat);

  const hillFarMat = tracker.makeMat('#8BB3A1', { roughness: 0.98 });
  const hillNearMat = tracker.makeMat('#6C9A7D', { roughness: 0.96 });
  const fenceMat = tracker.makeMat('#E6DCC6', { roughness: 0.9 });
  const flowerCoralMat = tracker.makeMat('#E26D5A', { roughness: 0.88 });
  const flowerGoldMat = tracker.makeMat('#F4C044', { roughness: 0.88 });
  const flowerLilacMat = tracker.makeMat('#A88CC4', { roughness: 0.88 });

  // ---------------------------------------------------------------------------
  // 1. Slab Brass Corner Plates & Radiator Floor Vent Register
  // ---------------------------------------------------------------------------
  addBlock(roomGroup, 0.22, 0.09, 0.03, -3.26, -0.04, 3.37, brassMat, false, true);
  addBlock(roomGroup, 0.03, 0.09, 0.22, -3.37, -0.04, 3.26, brassMat, false, true);
  addBlock(roomGroup, 0.22, 0.09, 0.03, 3.26, -0.04, 3.37, brassMat, false, true);
  addBlock(roomGroup, 0.03, 0.09, 0.22, 3.37, -0.04, 3.26, brassMat, false, true);

  // Slim floor register centered neatly right beside the window radiator
  const ventGroup = new THREE.Group();
  ventGroup.position.set(-2.68, 0.043, 0.0);
  addBlock(ventGroup, 0.26, 0.012, 0.56, 0, 0, 0, darkWalnut, false, true);
  for (let i = -2; i <= 2; i++) {
    addBlock(ventGroup, 0.18, 0.016, 0.04, 0, 0.002, i * 0.09, slateMat, false, true);
  }
  roomGroup.add(ventGroup);

  // ---------------------------------------------------------------------------
  // 2. Architectural Wainscoting, Chair Rail, Crown Trim, Switch & Outlet
  // ---------------------------------------------------------------------------
  addBlock(roomGroup, 6.42, 0.055, 0.055, 0, 1.15, -3.16, warmOak, false, true);
  addBlock(roomGroup, 6.42, 0.025, 0.07, 0, 1.185, -3.15, honeyWood, false, true);
  addBlock(roomGroup, 6.42, 0.075, 0.085, 0, 3.04, -3.145, creamMat, false, true);

  for (let x = -2.85; x <= 2.95; x += 0.72) {
    if (x > -0.58 && x < 1.62) continue;
    addBlock(roomGroup, 0.055, 0.86, 0.028, x, 0.69, -3.168, wainsMat, false, true);
  }

  addBlock(roomGroup, 0.055, 0.055, 2.02, -3.16, 1.15, -2.14, warmOak, false, true);
  addBlock(roomGroup, 0.055, 0.055, 2.02, -3.16, 1.15, 2.14, warmOak, false, true);
  addBlock(roomGroup, 0.085, 0.075, 6.42, -3.145, 3.04, 0, creamMat, false, true);
  for (const z of [-2.72, -2.02, -1.32, 1.32, 2.02, 2.72]) {
    addBlock(roomGroup, 0.028, 0.86, 0.055, -3.168, 0.69, z, wainsMat, false, true);
  }

  // Light switch plate with raised toggle beside the sofa & lamp nook
  const switchGroup = new THREE.Group();
  switchGroup.position.set(-1.52, 1.42, -3.165);
  addBlock(switchGroup, 0.14, 0.21, 0.025, 0, 0, 0, creamMat, false, true);
  addBlock(switchGroup, 0.045, 0.08, 0.036, 0, 0.01, 0.014, ivoryCeramic, false, true);
  addBlock(switchGroup, 0.018, 0.018, 0.015, 0, 0.075, 0.015, brassMat, false, false);
  addBlock(switchGroup, 0.018, 0.018, 0.015, 0, -0.075, 0.015, brassMat, false, false);
  roomGroup.add(switchGroup);

  // Twin wall electrical outlet + braided lamp power cord beside reading corner
  const outletGroup = new THREE.Group();
  outletGroup.position.set(-0.68, 0.44, -3.165);
  addBlock(outletGroup, 0.14, 0.2, 0.025, 0, 0, 0, creamMat, false, true);
  addBlock(outletGroup, 0.06, 0.045, 0.012, 0, 0.042, 0.014, slateMat, false, false);
  addBlock(outletGroup, 0.06, 0.045, 0.012, 0, -0.042, 0.014, slateMat, false, false);
  roomGroup.add(outletGroup);

  addBlock(roomGroup, 0.022, 0.34, 0.022, -0.86, 0.42, -3.02, cordMat, false, false);
  addBlock(roomGroup, 0.2, 0.022, 0.022, -0.77, 0.4, -3.1, cordMat, false, false);
  addBlock(roomGroup, 0.045, 0.045, 0.04, -0.68, 0.4, -3.145, cordMat, false, false);

  // ---------------------------------------------------------------------------
  // 3. Window Bay: Glass Glints, Brackets, Rings, Valance, Radiator & Exterior
  // ---------------------------------------------------------------------------
  const glassGroup = new THREE.Group();
  glassGroup.position.set(-3.36, 1.7, 0);
  const glassPane = addBlock(glassGroup, 0.018, 1.28, 1.84, 0, 0, 0, windowGlassMat, false, false);
  glassPane.renderOrder = 2;
  const glintA = addBlock(glassGroup, 0.022, 0.44, 0.06, 0.01, 0.24, -0.48, windowGlassMat, false, false);
  glintA.rotation.x = 0.58;
  const glintB = addBlock(glassGroup, 0.022, 0.22, 0.035, 0.01, -0.18, 0.5, windowGlassMat, false, false);
  glintB.rotation.x = 0.58;
  roomGroup.add(glassGroup);

  for (const bz of [-1.22, 1.22]) {
    addBlock(roomGroup, 0.14, 0.09, 0.06, -3.16, 2.52, bz, brassMat, false, true);
  }
  for (const rz of [-1.2, -1.04, 1.04, 1.2]) {
    addBlock(roomGroup, 0.09, 0.11, 0.035, -3.09, 2.51, rz, brassMat, false, false);
  }
  const valanceGroup = new THREE.Group();
  valanceGroup.position.set(-3.06, 2.42, 0);
  addBlock(valanceGroup, 0.09, 0.2, 2.42, 0, 0, 0, curtainMat, true, true);
  for (let i = -4; i <= 4; i++) {
    if (i % 2 === 0) {
      addBlock(valanceGroup, 0.105, 0.18, 0.14, 0.006, -0.015, i * 0.24, curtainFoldMat, false, true);
    }
  }
  roomGroup.add(valanceGroup);

  const radiatorGroup = new THREE.Group();
  radiatorGroup.position.set(-3.02, 0.04, 0);
  addBlock(radiatorGroup, 0.24, 0.64, 1.72, 0, 0.32, 0, creamMat, true, true);
  addBlock(radiatorGroup, 0.28, 0.055, 1.82, 0.01, 0.66, 0, warmOak, true, true);
  addBlock(radiatorGroup, 0.22, 0.08, 1.66, 0, 0.04, 0, wainsMat, false, true);
  for (let i = -5; i <= 5; i++) {
    addBlock(radiatorGroup, 0.04, 0.38, 0.065, 0.115, 0.34, i * 0.125, slateMat, false, true);
  }
  addBlock(radiatorGroup, 0.05, 0.08, 0.06, 0.04, 0.18, 0.9, brassMat, false, false);
  roomGroup.add(radiatorGroup);

  const flowerBox = new THREE.Group();
  flowerBox.position.set(-3.62, 0.98, 0);
  addBlock(flowerBox, 0.28, 0.22, 1.78, 0, 0, 0, warmOak, false, true);
  addBlock(flowerBox, 0.3, 0.04, 1.82, 0, 0.11, 0, darkWalnut, false, true);
  addBlock(flowerBox, 0.22, 0.05, 1.7, 0, 0.12, 0, soilMat, false, false);
  addBlock(flowerBox, 0.22, 0.18, 0.08, 0.04, -0.16, -0.62, darkIronMat, false, false);
  addBlock(flowerBox, 0.22, 0.18, 0.08, 0.04, -0.16, 0.62, darkIronMat, false, false);
  const bloomColors = [flowerCoralMat, flowerGoldMat, flowerLilacMat];
  for (let i = -3; i <= 3; i++) {
    const bz = i * 0.23;
    const h = 0.14 + Math.abs(i % 2) * 0.08;
    addBlock(flowerBox, 0.12, h, 0.12, (i % 2) * 0.03, 0.14 + h * 0.5, bz, leafBright, false, false);
    addBlock(
      flowerBox,
      0.085,
      0.085,
      0.085,
      (i % 2) * 0.03,
      0.19 + h,
      bz,
      bloomColors[Math.abs(i) % bloomColors.length],
      false,
      false,
    );
  }
  addBlock(flowerBox, 0.06, 0.18, 0.12, -0.13, -0.05, -0.32, leafDeep, false, false);
  addBlock(flowerBox, 0.06, 0.26, 0.1, -0.13, -0.09, 0.42, leafBright, false, false);
  roomGroup.add(flowerBox);

  const hillsGroup = new THREE.Group();
  addBlock(hillsGroup, 0.2, 1.35, 4.2, -5.8, 0.55, -1.3, hillFarMat, false, false);
  addBlock(hillsGroup, 0.2, 1.65, 3.6, -5.75, 0.72, 1.5, hillFarMat, false, false);
  addBlock(hillsGroup, 0.2, 1.05, 3.2, -5.15, 0.48, -0.8, hillNearMat, false, false);
  addBlock(hillsGroup, 0.2, 1.18, 2.8, -5.1, 0.54, 1.6, hillNearMat, false, false);
  addBlock(hillsGroup, 0.05, 0.05, 3.8, -4.45, 0.86, 0, fenceMat, false, false);
  for (let pz = -1.6; pz <= 1.6; pz += 0.28) {
    addBlock(hillsGroup, 0.05, 0.38, 0.09, -4.45, 0.92, pz, fenceMat, false, false);
  }
  outsideGroup.add(hillsGroup);

  // ---------------------------------------------------------------------------
  // 4. Main Hall Seating: 3-Seater Wooden Sofa / Diwan facing the room & TV
  // ---------------------------------------------------------------------------
  const sofaGroup = new THREE.Group();
  sofaGroup.position.set(-2.42, 0.04, -1.86);
  sofaGroup.rotation.y = Math.PI / 2;

  for (const lx of [-0.74, 0.74]) {
    for (const lz of [-0.38, 0.38]) {
      addBlock(sofaGroup, 0.1, 0.14, 0.1, lx, 0.07, lz, darkWalnut);
      addBlock(sofaGroup, 0.105, 0.03, 0.105, lx, 0.015, lz, brassMat, false, true);
    }
  }
  addBlock(sofaGroup, 1.68, 0.12, 0.92, 0, 0.18, 0, warmOak);
  addBlock(sofaGroup, 1.68, 0.05, 0.96, 0, 0.13, 0, darkWalnut);
  for (let i = -1; i <= 1; i++) {
    addBlock(sofaGroup, 0.47, 0.14, 0.78, i * 0.49, 0.31, 0.06, sofaMainMat);
  }
  addBlock(sofaGroup, 1.66, 0.56, 0.1, 0, 0.52, -0.42, darkWalnut);
  addBlock(sofaGroup, 1.68, 0.06, 0.14, 0, 0.81, -0.42, warmOak);
  for (let i = -1; i <= 1; i++) {
    const backCush = addBlock(sofaGroup, 0.47, 0.42, 0.18, i * 0.49, 0.55, -0.26, sofaMainMat);
    backCush.rotation.x = -0.14;
  }
  for (const ax of [-0.82, 0.82]) {
    addBlock(sofaGroup, 0.14, 0.34, 0.92, ax, 0.36, 0, warmOak);
    addBlock(sofaGroup, 0.18, 0.06, 0.96, ax, 0.55, 0, honeyWood);
    addBlock(sofaGroup, 0.14, 0.12, 0.58, ax * 0.82, 0.43, 0.05, sofaAccentMat);
  }
  const throwLeft = addBlock(sofaGroup, 0.28, 0.28, 0.12, -0.52, 0.49, -0.06, sofaPillowMat);
  throwLeft.rotation.set(-0.22, 0.28, 0.08);
  const throwRight = addBlock(sofaGroup, 0.26, 0.26, 0.12, 0.5, 0.48, -0.08, fabricMustard);
  throwRight.rotation.set(-0.2, -0.24, -0.06);
  addBlock(sofaGroup, 0.22, 0.05, 0.36, 0.82, 0.59, 0.14, fabricMustard);
  addBlock(sofaGroup, 0.05, 0.24, 0.34, 0.92, 0.46, 0.14, fabricMustard);
  addBlock(sofaGroup, 0.055, 0.035, 0.35, 0.92, 0.33, 0.14, creamMat, false, true);
  roomGroup.add(sofaGroup);

  // Slim walnut coffee table centered right in front of the sofa (facing the rug & TV)
  const coffeeTable = new THREE.Group();
  coffeeTable.position.set(-1.54, 0.04, -1.86);
  coffeeTable.rotation.y = Math.PI / 2;
  for (const lx of [-0.38, 0.38]) {
    for (const lz of [-0.14, 0.14]) {
      addBlock(coffeeTable, 0.055, 0.25, 0.055, lx, 0.125, lz, darkWalnut);
      addBlock(coffeeTable, 0.06, 0.025, 0.06, lx, 0.012, lz, brassMat, false, true);
    }
  }
  addBlock(coffeeTable, 0.92, 0.045, 0.38, 0, 0.27, 0, warmOak);
  addBlock(coffeeTable, 0.72, 0.025, 0.26, 0, 0.1, 0, honeyWood);
  // Decorative serving tray, mini ceramic teacup, coasters & TV remote
  addBlock(coffeeTable, 0.34, 0.025, 0.24, -0.18, 0.305, 0, creamMat);
  addBlock(coffeeTable, 0.11, 0.09, 0.11, -0.22, 0.36, -0.02, sageCeramic);
  addBlock(coffeeTable, 0.065, 0.055, 0.065, -0.11, 0.345, 0.04, ivoryCeramic);
  addBlock(coffeeTable, 0.075, 0.028, 0.19, 0.22, 0.306, 0.02, slateMat);
  addBlock(coffeeTable, 0.045, 0.012, 0.045, 0.22, 0.324, -0.03, fabricTerracotta, false, false);
  // Clothbound family photo album tucked neatly on the lower coffee table shelf
  addBlock(coffeeTable, 0.24, 0.038, 0.18, -0.06, 0.132, 0, fabricTerracotta);
  addBlock(coffeeTable, 0.244, 0.04, 0.03, -0.06, 0.132, 0.082, fabricMustard, false, false);
  addBlock(coffeeTable, 0.14, 0.008, 0.1, -0.06, 0.153, -0.01, creamMat, false, false);
  roomGroup.add(coffeeTable);

  // Wall-mounted wooden coat/hall rack above the sofa
  const hallRack = new THREE.Group();
  hallRack.position.set(-1.98, 1.92, -3.145);
  addBlock(hallRack, 1.38, 0.11, 0.055, 0, 0, 0, warmOak, false, true);
  addBlock(hallRack, 1.38, 0.028, 0.06, 0, 0.06, 0.005, honeyWood, false, true);
  for (const px of [-0.48, -0.16, 0.16, 0.48]) {
    addBlock(hallRack, 0.052, 0.052, 0.105, px, 0, 0.055, darkWalnut, false, true);
  }
  addBlock(hallRack, 0.03, 0.16, 0.025, -0.48, -0.11, 0.08, fabricLinen, false, false);
  addBlock(hallRack, 0.25, 0.28, 0.06, -0.48, -0.31, 0.07, fabricLinen, true, true);
  addBlock(hallRack, 0.25, 0.045, 0.065, -0.48, -0.21, 0.072, fabricTerracotta, false, false);
  addBlock(hallRack, 0.11, 0.38, 0.045, 0.48, -0.2, 0.075, fabricMustard, true, true);
  addBlock(hallRack, 0.11, 0.045, 0.05, 0.48, -0.39, 0.075, creamMat, false, false);
  roomGroup.add(hallRack);

  // Clean framed gallery duo above the hall rack (mature hall aesthetic)
  const addGalleryFrame = (x: number, y: number, w: number, h: number, art: 'arch' | 'horizon') => {
    const fg = new THREE.Group();
    fg.position.set(x, y, -3.145);
    addBlock(fg, w, h, 0.045, 0, 0, 0, darkWalnut);
    addBlock(fg, w - 0.09, h - 0.09, 0.05, 0, 0, 0.005, creamMat, false, true);
    if (art === 'arch') {
      addBlock(fg, w - 0.22, h - 0.2, 0.055, 0, -0.02, 0.008, fabricTerracotta, false, false);
      addBlock(fg, 0.14, 0.14, 0.06, 0, 0.08, 0.01, flowerGoldMat, false, false);
    } else {
      addBlock(fg, w - 0.2, 0.12, 0.055, 0, 0.08, 0.008, fabricTeal, false, false);
      addBlock(fg, w - 0.2, 0.12, 0.055, 0, -0.05, 0.008, leafBright, false, false);
      addBlock(fg, w - 0.2, 0.08, 0.055, 0, -0.14, 0.008, juteMat, false, false);
    }
    roomGroup.add(fg);
  };
  addGalleryFrame(-2.36, 2.52, 0.56, 0.46, 'arch');
  addGalleryFrame(-1.62, 2.52, 0.56, 0.46, 'horizon');

  const zoomHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  tracker.materials.push(zoomHitMat);

  const wallArtHitBox = new THREE.Mesh(
    tracker.trackGeometry(new THREE.BoxGeometry(1.42, 0.58, 0.2)),
    zoomHitMat,
  );
  wallArtHitBox.position.set(-1.99, 2.52, -3.12);
  roomGroup.add(wallArtHitBox);

  // ---------------------------------------------------------------------------
  // 5. Side Table & Lamp Nook: Lower Shelf, Teacup, Book & Brass Pull Chain
  // ---------------------------------------------------------------------------
  addBlock(lampTableGroup, 0.48, 0.04, 0.4, 0, 0.14, 0, honeyWood);
  addBlock(lampTableGroup, 0.22, 0.055, 0.16, -0.1, 0.19, 0.02, fabricTeal);
  addBlock(lampTableGroup, 0.18, 0.045, 0.14, -0.1, 0.24, 0.01, creamMat);
  addBlock(lampTableGroup, 0.15, 0.022, 0.15, 0.18, 0.57, 0.15, ivoryCeramic);
  addBlock(lampTableGroup, 0.1, 0.085, 0.1, 0.18, 0.615, 0.15, sageCeramic);
  addBlock(lampTableGroup, 0.03, 0.055, 0.025, 0.245, 0.615, 0.15, sageCeramic, false, false);
  addBlock(lampTableGroup, 0.015, 0.16, 0.015, 0.11, 0.78, 0.08, brassMat, false, false);
  addBlock(lampTableGroup, 0.038, 0.038, 0.038, 0.11, 0.695, 0.08, brassMat, false, false);
  addBlock(lampTableGroup, 0.375, 0.025, 0.375, 0, 0.82, 0, brassMat, false, false);
  addBlock(lampTableGroup, 0.275, 0.022, 0.275, 0, 1.07, 0, brassMat, false, false);

  // ---------------------------------------------------------------------------
  // 6. Main Hall Entertainment Wall: Acoustic Slats + Smart TV + Walnut Credenza
  // ---------------------------------------------------------------------------
  const tvCenterX = 0.52;

  // Vertical warm oak acoustic slat feature panel over dark charcoal felt
  const tvWallPanel = new THREE.Group();
  tvWallPanel.position.set(tvCenterX, 1.44, -3.165);
  addBlock(tvWallPanel, 2.04, 1.56, 0.03, 0, 0, 0, charcoalFelt, false, true);
  const slatCount = 17;
  for (let i = 0; i < slatCount; i++) {
    const sx = -0.96 + (i / (slatCount - 1)) * 1.92;
    addBlock(tvWallPanel, 0.058, 1.52, 0.048, sx, 0, 0.022, warmOak, false, true);
  }
  addBlock(tvWallPanel, 2.08, 0.04, 0.075, 0, 0.79, 0.025, darkWalnut, false, true);
  addBlock(tvWallPanel, 2.08, 0.04, 0.075, 0, -0.79, 0.025, darkWalnut, false, true);
  roomGroup.add(tvWallPanel);

  // Wall-mounted 55" flat-screen Smart TV with animated crisp pixel-art display
  const tvScreenCtrl = createVoxelTvScreen(tracker);
  const tvGroup = new THREE.Group();
  tvGroup.position.set(tvCenterX, 1.48, -3.055);
  // Wall mount bracket & cable management raceway dropping into credenza
  addBlock(tvGroup, 0.72, 0.28, 0.05, 0, 0, -0.05, darkIronMat, false, false);
  addBlock(tvGroup, 0.06, 0.62, 0.04, 0, -0.68, -0.05, cordMat, false, false);
  // Ultra-slim obsidian outer chassis & subtle bottom chin logo accent
  addBlock(tvGroup, 1.58, 0.92, 0.065, 0, 0, 0, tvBezelMat, true, true);
  addBlock(tvGroup, 1.58, 0.04, 0.072, 0, -0.45, 0.005, darkIronMat, false, false);
  addBlock(tvGroup, 0.08, 0.016, 0.01, 0, -0.45, 0.044, brassMat, false, false);
  addBlock(tvGroup, 0.022, 0.018, 0.012, 0.72, -0.45, 0.044, tvLedMat, false, false);

  const screenGeo = tracker.trackGeometry(new THREE.PlaneGeometry(1.48, 0.82));
  const screenMesh = new THREE.Mesh(screenGeo, tvScreenCtrl.material);
  screenMesh.position.set(0, 0.01, 0.036);
  tvGroup.add(screenMesh);

  // Soft ambient TV bias light washing the vertical oak slat wall behind the TV
  const tvBiasLight = new THREE.PointLight('#F6B982', 0.34, 3.2, 2);
  tvBiasLight.position.set(0, 0.04, -0.02);
  tvGroup.add(tvBiasLight);
  const tvHitBox = new THREE.Mesh(
    tracker.trackGeometry(new THREE.BoxGeometry(1.66, 0.98, 0.22)),
    zoomHitMat,
  );
  tvHitBox.position.set(0, 0, 0.04);
  tvGroup.add(tvHitBox);
  roomGroup.add(tvGroup);

  // Low mid-century walnut TV credenza (top surface at y = 0.56 inside group -> 0.60 world)
  const tvConsole = new THREE.Group();
  tvConsole.position.set(tvCenterX, 0.04, -2.74);

  for (const lx of [-0.76, 0, 0.76]) {
    for (const lz of [-0.16, 0.16]) {
      addBlock(tvConsole, 0.065, 0.14, 0.065, lx, 0.07, lz, darkWalnut);
      addBlock(tvConsole, 0.07, 0.028, 0.07, lx, 0.014, lz, brassMat, false, true);
    }
  }
  addBlock(tvConsole, 1.74, 0.4, 0.46, 0, 0.34, 0, darkWalnut);
  addBlock(tvConsole, 1.78, 0.055, 0.5, 0, 0.56, 0, warmOak);
  // Slatted sliding cabinet doors left & right with recessed brass pulls
  for (const side of [-1, 1]) {
    const dx = side * 0.55;
    addBlock(tvConsole, 0.52, 0.32, 0.03, dx, 0.34, 0.225, honeyWood, false, true);
    for (let s = -2; s <= 2; s++) {
      addBlock(tvConsole, 0.03, 0.28, 0.038, dx + s * 0.09, 0.34, 0.232, darkWalnut, false, false);
    }
    addBlock(tvConsole, 0.028, 0.11, 0.025, dx - side * 0.2, 0.34, 0.252, brassMat, false, false);
  }
  // Open center media bay with shelf, dark set-top box & green power LED
  addBlock(tvConsole, 0.54, 0.32, 0.36, 0, 0.34, 0.06, charcoalFelt, false, true);
  addBlock(tvConsole, 0.54, 0.03, 0.42, 0, 0.34, 0.04, warmOak, false, true);
  addBlock(tvConsole, 0.36, 0.075, 0.24, 0, 0.215, 0.08, tvBezelMat);
  addBlock(tvConsole, 0.024, 0.016, 0.01, 0.13, 0.215, 0.205, tvLedMat, false, false);
  addBlock(tvConsole, 0.24, 0.055, 0.18, -0.1, 0.382, 0.1, fabricTeal);
  addBlock(tvConsole, 0.18, 0.045, 0.16, 0.14, 0.378, 0.1, fabricLinen);

  // Sleek soundbar centered directly beneath the wall-mounted TV
  addBlock(tvConsole, 0.96, 0.082, 0.12, 0, 0.63, 0.06, soundbarGrilleMat);
  addBlock(tvConsole, 0.9, 0.018, 0.015, 0, 0.66, 0.122, brassMat, false, false);
  addBlock(tvConsole, 0.02, 0.016, 0.012, 0.41, 0.625, 0.122, tvLedMat, false, false);

  // Small vintage tabletop radio tucked on left side of credenza
  const radioGroup = new THREE.Group();
  radioGroup.position.set(-0.67, 0.59, -0.02);
  addBlock(radioGroup, 0.34, 0.19, 0.18, 0, 0.095, 0, darkWalnut);
  addBlock(radioGroup, 0.31, 0.15, 0.025, 0, 0.095, 0.082, warmOak, false, true);
  for (let i = 0; i < 3; i++) {
    addBlock(radioGroup, 0.15, 0.018, 0.018, -0.06, 0.058 + i * 0.036, 0.098, slateMat, false, false);
  }
  addBlock(radioGroup, 0.095, 0.042, 0.016, 0.085, 0.125, 0.098, dialAmberMat, false, false);
  addBlock(radioGroup, 0.036, 0.036, 0.028, 0.065, 0.06, 0.102, brassMat, false, false);
  addBlock(radioGroup, 0.036, 0.036, 0.028, 0.115, 0.06, 0.102, brassMat, false, false);
  const antenna = addBlock(radioGroup, 0.014, 0.22, 0.014, 0.12, 0.28, -0.04, brassMat, false, false);
  antenna.rotation.z = -0.24;
  const radioHitBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.42, 0.34),
    zoomHitMat,
  );
  tracker.geometries.push(radioHitBox.geometry);
  radioHitBox.position.set(0, 0.16, 0.04);
  radioGroup.add(radioHitBox);
  tvConsole.add(radioGroup);

  // Mini brass photo frame + tiny ceramic candle (properly scaled flame!) on right edge
  const miniFrame = new THREE.Group();
  miniFrame.position.set(0.62, 0.59, -0.06);
  miniFrame.rotation.y = -0.24;
  addBlock(miniFrame, 0.18, 0.22, 0.036, 0, 0.11, 0, brassMat);
  addBlock(miniFrame, 0.135, 0.175, 0.042, 0, 0.11, 0.008, creamMat, false, false);
  addBlock(miniFrame, 0.105, 0.08, 0.046, 0, 0.135, 0.012, fabricTeal, false, false);
  addBlock(miniFrame, 0.105, 0.06, 0.046, 0, 0.065, 0.012, leafBright, false, false);
  addBlock(miniFrame, 0.038, 0.038, 0.048, 0.02, 0.145, 0.014, flowerGoldMat, false, false);
  tvConsole.add(miniFrame);

  const candleGroup = new THREE.Group();
  candleGroup.position.set(0.79, 0.59, 0.12);
  addBlock(candleGroup, 0.11, 0.1, 0.11, 0, 0.05, 0, sageCeramic);
  addBlock(candleGroup, 0.085, 0.018, 0.085, 0, 0.1, 0, creamMat, false, false);
  const flameBaseW = 0.03;
  const flameBaseH = 0.052;
  const flameBaseD = 0.03;
  const candleFlame = addBlock(
    candleGroup,
    flameBaseW,
    flameBaseH,
    flameBaseD,
    0,
    0.138,
    0,
    flameMat,
    false,
    false,
  );
  const candleLight = new THREE.PointLight('#FFAE4D', 0.18, 1.5, 2);
  candleLight.position.set(0, 0.18, 0.06);
  candleGroup.add(candleLight);
  tvConsole.add(candleGroup);

  // Trailing pothos ivy cascading cleanly down the right side of the TV credenza
  const vineGroup = new THREE.Group();
  vineGroup.position.set(0.87, 0.57, 0.14);
  addBlock(vineGroup, 0.1, 0.075, 0.1, -0.06, 0.04, 0, terracottaMat);
  addBlock(vineGroup, 0.07, 0.07, 0.07, 0.02, 0.02, 0.04, leafBright, false, false);
  addBlock(vineGroup, 0.075, 0.09, 0.05, 0.03, -0.08, 0.05, leafDeep, false, false);
  addBlock(vineGroup, 0.068, 0.085, 0.05, 0.02, -0.19, 0.06, leafBright, false, false);
  addBlock(vineGroup, 0.06, 0.075, 0.045, 0.04, -0.29, 0.05, leafDeep, false, false);
  tvConsole.add(vineGroup);

  roomGroup.add(tvConsole);

  // Floating display shelf neatly crowning the acoustic TV feature wall
  const tvFloatShelf = new THREE.Group();
  tvFloatShelf.position.set(tvCenterX, 2.38, -3.09);
  addBlock(tvFloatShelf, 1.66, 0.05, 0.18, 0, 0, 0, warmOak);
  addBlock(tvFloatShelf, 0.036, 0.085, 0.12, -0.62, -0.055, -0.02, darkIronMat, false, false);
  addBlock(tvFloatShelf, 0.036, 0.085, 0.12, 0.62, -0.055, -0.02, darkIronMat, false, false);
  // Small potted succulent, leaning hardcover books & ceramic vase
  addBlock(tvFloatShelf, 0.11, 0.09, 0.11, -0.58, 0.07, 0.01, terracottaMat);
  addBlock(tvFloatShelf, 0.085, 0.075, 0.085, -0.58, 0.145, 0.01, leafBright, false, false);
  addBlock(tvFloatShelf, 0.06, 0.18, 0.13, -0.08, 0.115, -0.01, fabricTerracotta);
  addBlock(tvFloatShelf, 0.055, 0.21, 0.13, -0.015, 0.13, -0.01, fabricTeal);
  addBlock(tvFloatShelf, 0.05, 0.16, 0.13, 0.045, 0.105, -0.01, fabricMustard);
  addBlock(tvFloatShelf, 0.1, 0.16, 0.1, 0.56, 0.105, 0.01, ivoryCeramic);
  addBlock(tvFloatShelf, 0.045, 0.12, 0.045, 0.56, 0.22, 0.01, leafDeep, false, false);
  roomGroup.add(tvFloatShelf);

  // ---------------------------------------------------------------------------
  // 7. Hall Corner Reading/TV Lounge: Accent Armchair, Woven Pouf & Side Table
  //    Tucked in front-left corner facing across the rug straight toward the TV.
  // ---------------------------------------------------------------------------
  const accentChair = new THREE.Group();
  accentChair.position.set(-1.76, 0.04, 1.62);
  accentChair.rotation.y = 2.34;
  for (const lx of [-0.28, 0.28]) {
    for (const lz of [-0.26, 0.26]) {
      addBlock(accentChair, 0.065, 0.18, 0.065, lx, 0.09, lz, darkWalnut);
      addBlock(accentChair, 0.07, 0.024, 0.07, lx, 0.012, lz, brassMat, false, true);
    }
  }
  addBlock(accentChair, 0.68, 0.08, 0.62, 0, 0.21, 0, warmOak);
  addBlock(accentChair, 0.56, 0.13, 0.54, 0, 0.31, 0.03, fabricTeal);
  addBlock(accentChair, 0.66, 0.44, 0.08, 0, 0.52, -0.27, darkWalnut);
  const chairBack = addBlock(accentChair, 0.54, 0.38, 0.14, 0, 0.53, -0.17, fabricTeal);
  chairBack.rotation.x = -0.14;
  for (const ax of [-0.32, 0.32]) {
    addBlock(accentChair, 0.08, 0.28, 0.6, ax, 0.37, 0, warmOak);
    addBlock(accentChair, 0.11, 0.045, 0.62, ax, 0.52, 0, honeyWood);
  }
  const accentPillow = addBlock(accentChair, 0.22, 0.2, 0.09, 0.12, 0.45, -0.04, fabricMustard);
  accentPillow.rotation.set(-0.2, -0.32, -0.1);
  roomGroup.add(accentChair);

  // Cozy low woven jute ottoman pouf angled neatly near the accent chair
  const poufGroup = new THREE.Group();
  poufGroup.position.set(-1.12, 0.04, 2.02);
  addBlock(poufGroup, 0.46, 0.2, 0.46, 0, 0.1, 0, juteMat);
  addBlock(poufGroup, 0.42, 0.07, 0.42, 0, 0.23, 0, fabricLinen);
  addBlock(poufGroup, 0.48, 0.04, 0.48, 0, 0.12, 0, fabricTerracotta, false, true);
  roomGroup.add(poufGroup);

  // Tiny round-style walnut & brass coaster side table tucked beside the armchair
  const cornerSideTable = new THREE.Group();
  cornerSideTable.position.set(-2.48, 0.04, 1.24);
  addBlock(cornerSideTable, 0.06, 0.42, 0.06, 0, 0.21, 0, darkWalnut);
  addBlock(cornerSideTable, 0.28, 0.035, 0.28, 0, 0.018, 0, brassMat, false, true);
  addBlock(cornerSideTable, 0.36, 0.042, 0.36, 0, 0.44, 0, honeyWood);
  addBlock(cornerSideTable, 0.1, 0.08, 0.1, 0.05, 0.5, -0.04, ivoryCeramic);
  addBlock(cornerSideTable, 0.07, 0.07, 0.07, 0.05, 0.56, -0.04, leafBright, false, false);
  roomGroup.add(cornerSideTable);

  // ---------------------------------------------------------------------------
  // 8. Real-Time Analog Wooden Wall Clock (relocated clear of TV feature wall)
  // ---------------------------------------------------------------------------
  const clockGroup = new THREE.Group();
  clockGroup.position.set(2.3, 2.26, -3.145);
  addBlock(clockGroup, 0.54, 0.54, 0.065, 0, 0, 0, darkWalnut);
  addBlock(clockGroup, 0.48, 0.48, 0.075, 0, 0, 0.006, brassMat, false, true);
  addBlock(clockGroup, 0.41, 0.41, 0.08, 0, 0, 0.01, creamMat, false, true);
  for (let h = 0; h < 12; h++) {
    const angle = (h / 12) * Math.PI * 2;
    const isCardinal = h % 3 === 0;
    const r = 0.165;
    addBlock(
      clockGroup,
      isCardinal ? 0.032 : 0.018,
      isCardinal ? 0.032 : 0.018,
      0.012,
      Math.sin(angle) * r,
      Math.cos(angle) * r,
      0.055,
      slateMat,
      false,
      false,
    );
  }
  const hourHandPivot = new THREE.Group();
  hourHandPivot.position.set(0, 0, 0.058);
  addBlock(hourHandPivot, 0.026, 0.115, 0.012, 0, 0.048, 0, slateMat, false, false);
  clockGroup.add(hourHandPivot);

  const minuteHandPivot = new THREE.Group();
  minuteHandPivot.position.set(0, 0, 0.064);
  addBlock(minuteHandPivot, 0.02, 0.16, 0.01, 0, 0.07, 0, slateMat, false, false);
  clockGroup.add(minuteHandPivot);

  const secondHandPivot = new THREE.Group();
  secondHandPivot.position.set(0, 0, 0.07);
  addBlock(secondHandPivot, 0.01, 0.175, 0.008, 0, 0.076, 0, redSecondMat, false, false);
  clockGroup.add(secondHandPivot);

  addBlock(clockGroup, 0.036, 0.036, 0.025, 0, 0, 0.072, brassMat, false, false);
  roomGroup.add(clockGroup);

  // ---------------------------------------------------------------------------
  // 9. Potted Plant Saucer, Brass Chime, Umbrella & Left Wall Front Print/Keys
  // ---------------------------------------------------------------------------
  addBlock(plantGroup, 0.66, 0.05, 0.66, 0, 0.025, 0, terracottaMat, true, true);
  addBlock(plantGroup, 0.025, 0.22, 0.025, -0.14, 0.56, 0.12, honeyWood, false, false);
  addBlock(plantGroup, 0.12, 0.07, 0.02, -0.14, 0.67, 0.12, creamMat, false, false);

  const chimeGroup = new THREE.Group();
  chimeGroup.position.set(2.86, 2.02, -3.14);
  addBlock(chimeGroup, 0.075, 0.075, 0.06, 0, 0.18, 0, darkWalnut, false, false);
  addBlock(chimeGroup, 0.2, 0.032, 0.04, 0, 0.1, 0.02, brassMat, false, false);
  for (let i = -1; i <= 1; i++) {
    addBlock(
      chimeGroup,
      0.028,
      0.22 - Math.abs(i) * 0.05,
      0.028,
      i * 0.065,
      -0.055,
      0.02,
      brassMat,
      false,
      false,
    );
  }
  roomGroup.add(chimeGroup);

  const umbrellaGroup = new THREE.Group();
  umbrellaGroup.position.set(2.88, 0.04, -2.86);
  // Small walnut & brass umbrella stand grounding the corner
  addBlock(umbrellaGroup, 0.28, 0.42, 0.28, 0, 0.21, 0, darkWalnut);
  addBlock(umbrellaGroup, 0.31, 0.036, 0.31, 0, 0.42, 0, brassMat, false, true);
  addBlock(umbrellaGroup, 0.2, 0.03, 0.2, 0, 0.435, 0, charcoalFelt, false, false);
  addBlock(umbrellaGroup, 0.11, 0.44, 0.11, -0.02, 0.62, 0.01, fabricTeal);
  addBlock(umbrellaGroup, 0.04, 0.14, 0.04, -0.02, 0.9, 0.01, darkWalnut);
  addBlock(umbrellaGroup, 0.09, 0.035, 0.04, -0.06, 0.97, 0.01, darkWalnut);
  roomGroup.add(umbrellaGroup);

  // Left wall 2-tier floating display shelf above the key hook strip
  const leftWallShelf = new THREE.Group();
  leftWallShelf.position.set(-3.04, 1.72, 1.98);
  for (const sy of [0, 0.42]) {
    addBlock(leftWallShelf, 0.2, 0.045, 0.96, 0, sy, 0, warmOak);
    addBlock(leftWallShelf, 0.12, 0.08, 0.036, -0.04, sy - 0.055, -0.34, darkIronMat, false, false);
    addBlock(leftWallShelf, 0.12, 0.08, 0.036, -0.04, sy - 0.055, 0.34, darkIronMat, false, false);
  }
  // Lower tier: upright hardcover books & ceramic vase
  addBlock(leftWallShelf, 0.13, 0.2, 0.055, 0, 0.12, -0.28, fabricTeal);
  addBlock(leftWallShelf, 0.13, 0.23, 0.05, 0, 0.135, -0.22, fabricTerracotta);
  addBlock(leftWallShelf, 0.13, 0.18, 0.05, 0, 0.11, -0.16, fabricMustard);
  addBlock(leftWallShelf, 0.1, 0.14, 0.1, 0.01, 0.09, 0.24, ivoryCeramic);
  addBlock(leftWallShelf, 0.05, 0.12, 0.05, 0.01, 0.2, 0.24, leafDeep, false, false);
  // Upper tier: leaning botanical print & small trailing plant
  addBlock(leftWallShelf, 0.04, 0.38, 0.32, -0.05, 0.63, -0.16, warmOak);
  addBlock(leftWallShelf, 0.044, 0.29, 0.23, -0.045, 0.63, -0.16, creamMat, false, true);
  addBlock(leftWallShelf, 0.048, 0.16, 0.03, -0.04, 0.61, -0.16, leafDeep, false, false);
  addBlock(leftWallShelf, 0.048, 0.07, 0.09, -0.04, 0.66, -0.12, leafBright, false, false);
  addBlock(leftWallShelf, 0.048, 0.06, 0.07, -0.04, 0.71, -0.18, flowerGoldMat, false, false);
  addBlock(leftWallShelf, 0.11, 0.09, 0.11, 0.01, 0.485, 0.28, terracottaMat);
  addBlock(leftWallShelf, 0.09, 0.08, 0.09, 0.01, 0.56, 0.28, leafBright, false, false);
  roomGroup.add(leftWallShelf);

  const keyStrip = new THREE.Group();
  keyStrip.position.set(-3.145, 1.24, 1.98);
  addBlock(keyStrip, 0.045, 0.08, 0.42, 0, 0, 0, darkWalnut, false, true);
  for (const kz of [-0.12, 0.12]) {
    addBlock(keyStrip, 0.075, 0.028, 0.028, 0.028, 0, kz, brassMat, false, false);
  }
  addBlock(keyStrip, 0.02, 0.11, 0.028, 0.048, -0.07, -0.12, brassMat, false, false);
  addBlock(keyStrip, 0.02, 0.045, 0.045, 0.048, -0.02, -0.12, brassMat, false, false);
  roomGroup.add(keyStrip);

  // ---------------------------------------------------------------------------
  // 10. Heroic Vintage Crimson Rotary Telephone on Oak Wall Shelf (below clock)
  // ---------------------------------------------------------------------------
  const makeRotaryDialTexture = (): THREE.CanvasTexture => {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const cx = size / 2;
      const cy = size / 2;
      // Outer dark rim shadow
      ctx.fillStyle = '#2A231E';
      ctx.beginPath();
      ctx.arc(cx, cy, 62, 0, Math.PI * 2);
      ctx.fill();
      // Cream dial backing plate
      ctx.fillStyle = '#FAF4E6';
      ctx.beginPath();
      ctx.arc(cx, cy, 56, 0, Math.PI * 2);
      ctx.fill();
      // Subtle metallic inner ring track
      ctx.strokeStyle = '#C9BC9F';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 39, 0, Math.PI * 2);
      ctx.stroke();
      // 10 iconic rotary finger holes in classic arc
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI * 0.15 - i * 0.48;
        const hx = cx + Math.cos(angle) * 39;
        const hy = cy + Math.sin(angle) * 39;
        ctx.fillStyle = '#1D1B18';
        ctx.beginPath();
        ctx.arc(hx, hy, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E8DFC8';
        ctx.beginPath();
        ctx.arc(hx, hy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Red center emblem with brass ring
      ctx.fillStyle = '#C92A2A';
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#D8B05A';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FAF4E6';
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tracker.trackTexture(tex);
  };

  const phoneRedGloss = tracker.makeMat('#D12E28', {
    roughness: 0.24,
    emissive: '#3D0806',
    emissiveIntensity: 0.18,
  });
  const phoneRedDark = tracker.makeMat('#8E1C18', { roughness: 0.3 });
  const phoneBakelite = makeMetalMat(tracker, '#1E1D21', 0.26, 0.2);
  const dialFaceMat = tracker.makeMat('#FFFFFF', {
    roughness: 0.28,
    map: makeRotaryDialTexture(),
  });
  const dialSideMat = tracker.makeMat('#EFE8D8', { roughness: 0.32 });

  const phoneGroup = new THREE.Group();
  phoneGroup.position.set(2.3, 1.38, -3.14);

  // Deep oak wall shelf + walnut mounting backplate + iron corbel brackets
  addBlock(phoneGroup, 0.62, 0.22, 0.045, 0, 0.08, 0.022, darkWalnut, true, true);
  addBlock(phoneGroup, 0.64, 0.032, 0.055, 0, 0.196, 0.028, warmOak, true, true);
  for (const rx of [-0.26, 0.26]) {
    for (const ry of [0.045, 0.145]) {
      addBlock(phoneGroup, 0.024, 0.024, 0.018, rx, ry, 0.048, brassMat, false, false);
    }
  }
  addBlock(phoneGroup, 0.66, 0.055, 0.44, 0, 0, 0.22, warmOak, true, true);
  addBlock(phoneGroup, 0.68, 0.038, 0.03, 0, -0.01, 0.44, darkWalnut, true, true);
  for (const bx of [-0.23, 0.23]) {
    addBlock(phoneGroup, 0.04, 0.18, 0.035, bx, -0.105, 0.022, darkIronMat, true, true);
    addBlock(phoneGroup, 0.04, 0.035, 0.34, bx, -0.045, 0.17, darkIronMat, true, true);
    const strut = addBlock(phoneGroup, 0.032, 0.032, 0.26, bx, -0.11, 0.16, darkIronMat, true, true);
    strut.rotation.x = 0.62;
  }

  // Sculpted vintage red cradle phone angled slightly toward the diorama camera (+X, +Z)
  const phoneBody = new THREE.Group();
  phoneBody.position.set(0, 0.028, 0.22);
  phoneBody.rotation.y = 0.28;

  // Brass corner feet + dark crimson bevel plinth + main glossy crimson body
  for (const fx of [-0.16, 0.16]) {
    for (const fz of [-0.11, 0.11]) {
      addBlock(phoneBody, 0.046, 0.022, 0.046, fx, 0.011, fz, brassMat, false, true);
    }
  }
  addBlock(phoneBody, 0.42, 0.048, 0.3, 0, 0.044, 0, phoneRedDark, true, true);
  addBlock(phoneBody, 0.38, 0.13, 0.26, 0, 0.125, -0.01, phoneRedGloss, true, true);
  addBlock(phoneBody, 0.39, 0.02, 0.02, 0, 0.068, 0.138, brassMat, false, false);

  // Subtle green ready indicator & mini cream card strip on front plinth
  addBlock(phoneBody, 0.032, 0.028, 0.018, -0.145, 0.046, 0.154, tvLedMat, false, false);
  addBlock(phoneBody, 0.13, 0.03, 0.014, 0.085, 0.046, 0.152, creamMat, false, true);

  // Rear elevated deck (supports cradle forks) + angled front slope (supports dial)
  addBlock(phoneBody, 0.35, 0.1, 0.14, 0, 0.225, -0.065, phoneRedGloss, true, true);
  const frontSlope = addBlock(phoneBody, 0.34, 0.09, 0.19, 0, 0.175, 0.055, phoneRedGloss, true, true);
  frontSlope.rotation.x = 0.56;

  // Prominent angled ivory rotary dial facing up and forward (+Z) toward camera
  const dialPivot = new THREE.Group();
  dialPivot.position.set(0, 0.215, 0.088);
  dialPivot.rotation.x = 0.56;

  const dialRim = new THREE.Mesh(
    tracker.trackGeometry(new THREE.CylinderGeometry(0.118, 0.128, 0.032, 16)),
    brassMat,
  );
  dialRim.castShadow = true;
  dialRim.receiveShadow = true;
  dialPivot.add(dialRim);

  const dialDisc = new THREE.Mesh(
    tracker.trackGeometry(new THREE.CylinderGeometry(0.105, 0.105, 0.018, 16)),
    [dialSideMat, dialFaceMat, dialSideMat],
  );
  dialDisc.position.y = 0.018;
  dialPivot.add(dialDisc);

  // Brass finger-stop tab at bottom-right of rotary wheel
  addBlock(dialPivot, 0.028, 0.028, 0.014, 0.072, 0.032, 0.062, brassMat, false, false);
  phoneBody.add(dialPivot);

  // Twin gleaming brass ringer bells + center striker hammer
  const bellGeo = tracker.trackGeometry(new THREE.CylinderGeometry(0.048, 0.082, 0.068, 12));
  const bellGroups: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const bellGroup = new THREE.Group();
    bellGroup.position.set(side * 0.145, 0.285, 0.025);
    bellGroup.rotation.x = 0.45;
    const dome = new THREE.Mesh(bellGeo, brassMat);
    dome.castShadow = true;
    dome.receiveShadow = true;
    bellGroup.add(dome);
    addBlock(bellGroup, 0.028, 0.028, 0.028, 0, 0.044, 0, darkIronMat, false, false);
    phoneBody.add(bellGroup);
    bellGroups.push(bellGroup);
  }
  const strikerHammer = addBlock(phoneBody, 0.018, 0.055, 0.018, 0, 0.285, 0.03, darkIronMat, false, false);
  const strikerHead = addBlock(phoneBody, 0.034, 0.034, 0.034, 0, 0.312, 0.035, brassMat, false, false);

  // Expanding 3D ringing sound waves radiating straight from the twin brass bells
  const phoneWaveGroup = new THREE.Group();
  phoneWaveGroup.position.set(0, 0.305, 0.045);
  phoneWaveGroup.visible = false;
  const phoneRingHaloGeo = tracker.trackGeometry(new THREE.RingGeometry(0.22, 0.255, 16));
  const phoneRingWaves: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
  for (let i = 0; i < 2; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i === 0 ? '#f4b41b' : '#b93524',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    tracker.materials.push(mat);
    const ringMesh = new THREE.Mesh(phoneRingHaloGeo, mat);
    phoneWaveGroup.add(ringMesh);
    phoneRingWaves.push({ mesh: ringMesh, mat, phase: i * 0.5 });
  }
  const waveBarMat = new THREE.MeshBasicMaterial({
    color: '#f4b41b',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    toneMapped: false,
  });
  tracker.materials.push(waveBarMat);
  const waveBarGeo = tracker.trackGeometry(new THREE.BoxGeometry(0.03, 0.11, 0.02));
  const leftWaveBars: THREE.Mesh[] = [];
  const rightWaveBars: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const lBar = new THREE.Mesh(waveBarGeo, waveBarMat);
    lBar.position.set(-0.31 - i * 0.09, 0.02 + i * 0.04, 0.02);
    lBar.rotation.z = 0.28 + i * 0.14;
    phoneWaveGroup.add(lBar);
    leftWaveBars.push(lBar);

    const rBar = new THREE.Mesh(waveBarGeo, waveBarMat);
    rBar.position.set(0.31 + i * 0.09, 0.02 + i * 0.04, 0.02);
    rBar.rotation.z = -0.28 - i * 0.14;
    phoneWaveGroup.add(rBar);
    rightWaveBars.push(rBar);
  }
  phoneGroup.add(phoneWaveGroup);

  // Tall brass cradle forks holding the wide curved handset
  for (const side of [-1, 1]) {
    addBlock(phoneBody, 0.036, 0.09, 0.036, side * 0.115, 0.305, -0.065, brassMat, true, true);
    addBlock(phoneBody, 0.042, 0.022, 0.095, side * 0.115, 0.345, -0.065, brassMat, true, true);
    addBlock(phoneBody, 0.042, 0.038, 0.018, side * 0.115, 0.365, -0.105, brassMat, false, false);
    addBlock(phoneBody, 0.042, 0.038, 0.018, side * 0.115, 0.365, -0.025, brassMat, false, false);
  }

  // Wide iconic curved vintage handset (0.66m span across top, flared red bell cups + brass collars)
  addBlock(phoneBody, 0.38, 0.062, 0.075, 0, 0.382, -0.065, phoneRedGloss, true, true);
  for (const side of [-1, 1]) {
    const arm = addBlock(phoneBody, 0.13, 0.056, 0.072, side * 0.2, 0.358, -0.06, phoneRedGloss, true, true);
    arm.rotation.z = side * -0.38;
    addBlock(phoneBody, 0.034, 0.072, 0.084, side * 0.232, 0.338, -0.055, brassMat, false, true);
    addBlock(phoneBody, 0.115, 0.065, 0.115, side * 0.275, 0.315, -0.05, phoneRedGloss, true, true);
    addBlock(phoneBody, 0.145, 0.055, 0.145, side * 0.275, 0.275, -0.05, phoneRedDark, true, true);
    addBlock(phoneBody, 0.13, 0.022, 0.13, side * 0.275, 0.242, -0.05, phoneBakelite, false, false);
  }

  // Chunky looping black coiled handset cord linking left cup down to side brass jack
  addBlock(phoneBody, 0.04, 0.04, 0.04, -0.2, 0.095, 0.02, brassMat, false, false);
  const cordCoils: [number, number, number][] = [
    [-0.275, 0.205, -0.03],
    [-0.31, 0.165, -0.01],
    [-0.285, 0.125, 0.01],
    [-0.315, 0.085, 0.025],
    [-0.275, 0.055, 0.03],
    [-0.235, 0.075, 0.025],
  ];
  for (const [cx, cy, cz] of cordCoils) {
    addBlock(phoneBody, 0.042, 0.04, 0.042, cx, cy, cz, phoneBakelite, true, true);
  }

  phoneGroup.add(phoneBody);

  // Generous invisible tap target covering shelf, dial, bells, and handset
  const phoneHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  tracker.materials.push(phoneHitMat);
  const phoneHitBox = new THREE.Mesh(
    tracker.trackGeometry(new THREE.BoxGeometry(0.84, 0.64, 0.56)),
    phoneHitMat,
  );
  phoneHitBox.position.set(0, 0.18, 0.2);
  phoneGroup.add(phoneHitBox);
  roomGroup.add(phoneGroup);

  let lastSecond = -1;
  const syncClock = () => {
    const now = new Date();
    const sec = now.getSeconds();
    if (sec === lastSecond) return;
    lastSecond = sec;
    const min = now.getMinutes();
    const hr = now.getHours() % 12;
    hourHandPivot.rotation.z = -((hr + min / 60) / 12) * Math.PI * 2;
    minuteHandPivot.rotation.z = -((min + sec / 60) / 60) * Math.PI * 2;
    secondHandPivot.rotation.z = -(sec / 60) * Math.PI * 2;
  };
  syncClock();

  const update = (
    elapsedSec: number,
    lightsOff: boolean,
    reducedMotion: boolean,
    state?: LivingRoomDetailsState,
  ) => {
    syncClock();
    tvScreenCtrl.update(elapsedSec, lightsOff, reducedMotion);
    tvBiasLight.intensity = lightsOff ? 0.62 : 0.24;

    const phoneRinging = Boolean(state?.phoneRinging);
    const phoneRingingActive = Boolean(state?.phoneRingingActive);
    if ((phoneRinging || phoneRingingActive) && !reducedMotion) {
      const burst = phoneRingingActive || Math.sin(elapsedSec * 3.1) > -0.25;
      if (burst) {
        const shakeAmt = phoneRingingActive ? 0.09 : 0.05;
        const hopAmt = phoneRingingActive ? 0.022 : 0.012;
        phoneBody.rotation.z = Math.sin(elapsedSec * 56) * shakeAmt;
        phoneBody.position.y = 0.028 + Math.abs(Math.sin(elapsedSec * 36)) * hopAmt;
        const bellTilt = Math.sin(elapsedSec * 64) * (phoneRingingActive ? 0.16 : 0.08);
        if (bellGroups[0]) bellGroups[0].rotation.z = bellTilt;
        if (bellGroups[1]) bellGroups[1].rotation.z = -bellTilt;
        strikerHammer.rotation.z = Math.sin(elapsedSec * 72) * (phoneRingingActive ? 0.42 : 0.22);
        strikerHead.position.x = Math.sin(elapsedSec * 72) * (phoneRingingActive ? 0.045 : 0.022);
      } else {
        phoneBody.rotation.z = 0;
        phoneBody.position.y = 0.028;
        if (bellGroups[0]) bellGroups[0].rotation.z = 0;
        if (bellGroups[1]) bellGroups[1].rotation.z = 0;
        strikerHammer.rotation.z = 0;
        strikerHead.position.x = 0;
      }

      phoneWaveGroup.visible = true;
      const waveSpeed = phoneRingingActive ? 1.55 : 0.85;
      const peakOpacity = phoneRingingActive ? 0.88 : 0.45;
      for (const wave of phoneRingWaves) {
        const t = (elapsedSec * waveSpeed + wave.phase) % 1;
        const scale = 0.72 + t * 1.45;
        wave.mesh.scale.set(scale, scale, 1);
        wave.mat.opacity = (1 - t) * peakOpacity;
      }
      const barPulse = burst ? (phoneRingingActive ? 0.92 : 0.58) : 0.15;
      waveBarMat.opacity = barPulse;
      for (let i = 0; i < leftWaveBars.length; i++) {
        const waveOff = Math.sin(elapsedSec * (phoneRingingActive ? 22 : 10) - i * 1.4) * 0.035;
        leftWaveBars[i].position.x = -0.31 - i * 0.095 - Math.abs(waveOff);
        leftWaveBars[i].scale.y = 0.8 + (i === 0 ? 0.35 : 0.55) * Math.abs(Math.sin(elapsedSec * 14 + i));
        rightWaveBars[i].position.x = 0.31 + i * 0.095 + Math.abs(waveOff);
        rightWaveBars[i].scale.y = leftWaveBars[i].scale.y;
      }
    } else {
      phoneBody.rotation.z = 0;
      phoneBody.position.y = 0.028;
      if (bellGroups[0]) bellGroups[0].rotation.z = 0;
      if (bellGroups[1]) bellGroups[1].rotation.z = 0;
      strikerHammer.rotation.z = 0;
      strikerHead.position.x = 0;
      phoneWaveGroup.visible = false;
    }

    const radioPlaying = Boolean(state?.radioPlaying);
    if (radioPlaying && !reducedMotion) {
      const pulse = Math.abs(Math.sin(elapsedSec * 7.5));
      radioGroup.position.y = 0.59 + pulse * 0.009;
      radioGroup.scale.set(1 + pulse * 0.025, 1 + pulse * 0.03, 1 + pulse * 0.025);
      antenna.rotation.z = -0.24 + Math.sin(elapsedSec * 10.5) * 0.05;
    } else {
      radioGroup.position.y = 0.59;
      radioGroup.scale.set(1, 1, 1);
      antenna.rotation.z = -0.24;
    }

    if (reducedMotion) {
      candleFlame.scale.set(flameBaseW, flameBaseH, flameBaseD);
      candleLight.intensity = lightsOff ? 0.45 : 0.18;
      return;
    }
    const flicker =
      Math.sin(elapsedSec * 9.5) * 0.08 + Math.cos(elapsedSec * 15.2) * 0.05;
    candleFlame.scale.set(
      flameBaseW * (1 + flicker * 0.4),
      flameBaseH * (1 + flicker * 0.9),
      flameBaseD * (1 + flicker * 0.4),
    );
    candleLight.intensity = (lightsOff ? 0.52 : 0.18) + flicker * 0.1;
    chimeGroup.rotation.z = Math.sin(elapsedSec * 1.4) * 0.022;
  };

  return {
    update,
    setTvSlideshow: tvScreenCtrl.setSlideshow,
    disposeTvSlideshow: tvScreenCtrl.dispose,
    phoneHitBox,
    tvHitBox,
    radioHitBox,
    wallArtHitBox,
  };
}
