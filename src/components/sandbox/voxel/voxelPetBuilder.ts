import * as THREE from 'three';
import {
  CoatStyle,
  CollarStyle,
  DogSizeStyle,
  EarStyle,
  LookCustomization,
  TailStyle,
} from '../../../types/customization';
import { PetSpecies } from '../../../types/pet';
import { VoxelResourceTracker } from './voxelMaterials';
import { createVoxelPixelTextures } from './voxelPixelTextures';

export type PetMoodIcon = 'none' | 'treat' | 'ball';

export interface VoxelLegRefs {
  hip: THREE.Group;
  knee: THREE.Group;
}

export interface VoxelPetRefs {
  rootGroup: THREE.Group;
  scaleGroup: THREE.Group;
  bodyGroup: THREE.Group;
  collarTagPivot: THREE.Group;
  headGroup: THREE.Group;
  leftEarBasePivot: THREE.Group;
  leftEarTipPivot: THREE.Group;
  rightEarBasePivot: THREE.Group;
  rightEarTipPivot: THREE.Group;
  tailBasePivot: THREE.Group;
  tailMidPivot: THREE.Group;
  tailTipPivot: THREE.Group;
  legFL: VoxelLegRefs;
  legFR: VoxelLegRefs;
  legBL: VoxelLegRefs;
  legBR: VoxelLegRefs;
  leftEyelid: THREE.Group;
  rightEyelid: THREE.Group;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  jawPivot: THREE.Group;
  tonguePivot: THREE.Group;
  shadowMesh: THREE.Mesh;
  selectionRing: THREE.Group;
  petHitBox: THREE.Mesh;
  moodBubbleGroup: THREE.Group;
  moodTreatIcon: THREE.Group;
  moodBallIcon: THREE.Group;
  setMoodIcon: (icon: PetMoodIcon) => void;
  setSelected: (selected: boolean) => void;
  getSpecies: () => PetSpecies;
  getTailStyle: () => TailStyle;
  getEarStyle: () => EarStyle;
  getSizeScale: () => number;
  applyLookCustomization: (look: LookCustomization, species?: PetSpecies) => void;
}

const COAT_PALETTES: Record<
  CoatStyle,
  {
    coat: string;
    dark: string;
    warm: string;
    belly: string;
    cream: string;
    earInner: string;
    spots: boolean;
    lightWhiskers: boolean;
  }
> = {
  apricot: {
    coat: '#D9822B',
    dark: '#B25E19',
    warm: '#E3943E',
    belly: '#EDD2A8',
    cream: '#F6F2E8',
    earInner: '#F2C3B2',
    spots: false,
    lightWhiskers: false,
  },
  cream: {
    coat: '#ECCE94',
    dark: '#C59E5E',
    warm: '#F2DAAD',
    belly: '#F7EAD0',
    cream: '#FFF9ED',
    earInner: '#F5CBC0',
    spots: false,
    lightWhiskers: false,
  },
  cocoa: {
    coat: '#7D4D30',
    dark: '#57331D',
    warm: '#965F3E',
    belly: '#C79F7A',
    cream: '#EFE2CF',
    earInner: '#D99E93',
    spots: false,
    lightWhiskers: true,
  },
  tuxedo: {
    coat: '#2F333B',
    dark: '#1D2026',
    warm: '#414652',
    belly: '#EDE9DF',
    cream: '#F6F2E8',
    earInner: '#D8A29C',
    spots: false,
    lightWhiskers: true,
  },
  dalmatian: {
    coat: '#F5F2EA',
    dark: '#2A2826',
    warm: '#EAE4D7',
    belly: '#FFFFFF',
    cream: '#FCFBF7',
    earInner: '#E7B0A8',
    spots: true,
    lightWhiskers: false,
  },
};

const COLLAR_PALETTES: Record<
  Exclude<CollarStyle, 'none'>,
  { band: string; tag: string }
> = {
  red: { band: '#B93524', tag: '#F4B41B' },
  teal: { band: '#2F8F8B', tag: '#E8EDF2' },
  gold: { band: '#DFA022', tag: '#B93524' },
  berry: { band: '#7A3E6B', tag: '#F7CC4D' },
};

const DOG_SIZE_SCALES: Record<DogSizeStyle, number> = {
  small: 0.84,
  medium: 1.0,
  large: 1.17,
};

export function buildVoxelPet(tracker: VoxelResourceTracker): VoxelPetRefs {
  const rootGroup = new THREE.Group();
  const scaleGroup = new THREE.Group();
  rootGroup.add(scaleGroup);

  const unitBox = tracker.trackGeometry(new THREE.BoxGeometry(1, 1, 1));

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

  // Matte-voxel coat & accessory materials with crisp NearestFilter pixel textures
  const pxTex = createVoxelPixelTextures(tracker);
  const coatMat = tracker.makeMat('#D9822B', { roughness: 0.88, map: pxTex.furCoat });
  const coatDarkMat = tracker.makeMat('#B25E19', { roughness: 0.9, map: pxTex.furCoat });
  const coatWarmMat = tracker.makeMat('#E3943E', { roughness: 0.88, map: pxTex.furCoat });
  const bellyMat = tracker.makeMat('#EDD2A8', { roughness: 0.9, map: pxTex.furCoat });
  const creamMat = tracker.makeMat('#F6F2E8', { roughness: 0.88, map: pxTex.furCoat });
  const collarMat = tracker.makeMat('#B93524', { roughness: 0.82, map: pxTex.wovenFabric });
  const tagMat = tracker.makeMat('#F4B41B', { roughness: 0.62 });
  const darkMat = tracker.makeMat('#1D1B18', { roughness: 0.85 });
  const noseMat = tracker.makeMat('#26221E', { roughness: 0.52 });
  const catNoseMat = tracker.makeMat('#DC7882', { roughness: 0.62 });
  const whiskerMat = tracker.makeMat('#2F2A25', { roughness: 0.78 });
  const eyeScleraMat = tracker.makeMat('#EDE9DF', { roughness: 0.85 });
  const eyeShineMat = tracker.makeMat('#FFFFFF', {
    roughness: 0.35,
    emissive: '#FFFFFF',
    emissiveIntensity: 0.3,
  });
  const blushMat = tracker.makeMat('#E8867A', { roughness: 0.9 });
  const tongueMat = tracker.makeMat('#EE7B8C', { roughness: 0.82 });
  const earInnerMat = tracker.makeMat('#F2C3B2', { roughness: 0.9 });
  const bubbleBgMat = tracker.makeMat('#F6F2E8', {
    roughness: 0.8,
    emissive: '#F6F2E8',
    emissiveIntensity: 0.25,
  });
  const moodBallRedMat = tracker.makeMat('#B93524', { roughness: 0.82 });
  const moodBoneGoldMat = tracker.makeMat('#F4B41B', { roughness: 0.72 });

  // Ground contact shadow
  const shadowGeo = tracker.trackGeometry(new THREE.PlaneGeometry(0.8, 0.84));
  const shadowMat = new THREE.MeshBasicMaterial({
    color: '#1D1B18',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  tracker.materials.push(shadowMat);
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.009;
  rootGroup.add(shadowMesh);

  // Crisp pixel selection ring (shown when user taps a pet)
  const selectionRing = new THREE.Group();
  const selBarMat = new THREE.MeshBasicMaterial({
    color: '#F4B41B',
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  tracker.materials.push(selBarMat);
  const selEdgeGeo = tracker.trackGeometry(new THREE.PlaneGeometry(0.92, 0.075));
  const selN = new THREE.Mesh(selEdgeGeo, selBarMat);
  selN.rotation.x = -Math.PI / 2;
  selN.position.set(0, 0.015, -0.44);
  const selS = new THREE.Mesh(selEdgeGeo, selBarMat);
  selS.rotation.x = -Math.PI / 2;
  selS.position.set(0, 0.015, 0.44);
  const selE = new THREE.Mesh(selEdgeGeo, selBarMat);
  selE.rotation.x = -Math.PI / 2;
  selE.rotation.z = Math.PI / 2;
  selE.position.set(0.44, 0.015, 0);
  const selW = new THREE.Mesh(selEdgeGeo, selBarMat);
  selW.rotation.x = -Math.PI / 2;
  selW.rotation.z = Math.PI / 2;
  selW.position.set(-0.44, 0.015, 0);
  selectionRing.add(selN, selS, selE, selW);
  selectionRing.visible = false;
  rootGroup.add(selectionRing);

  // Invisible raycast hitbox
  const hitGeo = tracker.trackGeometry(new THREE.BoxGeometry(0.95, 1.15, 1.05));
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  tracker.materials.push(hitMat);
  const petHitBox = new THREE.Mesh(hitGeo, hitMat);
  petHitBox.position.set(0, 0.55, 0.05);
  rootGroup.add(petHitBox);

  // 1. Articulated 2-Segment Legs + Lighter Paw Socks + 3-Toe Micro-Voxels
  const makeLeg = (x: number, z: number): VoxelLegRefs => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.24, z);
    addBlock(hip, 0.145, 0.115, 0.145, 0, -0.055, 0, coatMat);
    addBlock(hip, 0.125, 0.04, 0.125, 0, 0.005, 0, coatWarmMat);

    const knee = new THREE.Group();
    knee.position.set(0, -0.105, 0);
    addBlock(knee, 0.125, 0.085, 0.125, 0, -0.04, 0, coatWarmMat);
    addBlock(knee, 0.15, 0.055, 0.17, 0, -0.105, 0.018, creamMat);
    // Crisp 3-toe pixel nubs & subtle claw specks
    addBlock(knee, 0.036, 0.036, 0.045, -0.048, -0.116, 0.105, creamMat);
    addBlock(knee, 0.036, 0.038, 0.05, 0, -0.116, 0.11, creamMat);
    addBlock(knee, 0.036, 0.036, 0.045, 0.048, -0.116, 0.105, creamMat);
    addBlock(knee, 0.022, 0.02, 0.024, -0.048, -0.124, 0.126, darkMat, false, false);
    addBlock(knee, 0.022, 0.02, 0.024, 0, -0.124, 0.132, darkMat, false, false);
    addBlock(knee, 0.022, 0.02, 0.024, 0.048, -0.124, 0.126, darkMat, false, false);
    // Soft paw pad underneath
    addBlock(knee, 0.1, 0.018, 0.1, 0, -0.135, 0.025, bellyMat, false, false);
    hip.add(knee);

    scaleGroup.add(hip);
    return { hip, knee };
  };

  const legFL = makeLeg(0.155, 0.19);
  const legFR = makeLeg(-0.155, 0.19);
  const legBL = makeLeg(0.145, -0.195);
  const legBR = makeLeg(-0.145, -0.195);

  // 2. Layered Body & Tapered Proportions + Haunch/Chest Fur Steps
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.37, 0);
  scaleGroup.add(bodyGroup);

  addBlock(bodyGroup, 0.5, 0.32, 0.31, 0, 0.01, 0.12, coatMat);
  addBlock(bodyGroup, 0.44, 0.29, 0.29, 0, 0.0, -0.14, coatMat);
  addBlock(bodyGroup, 0.39, 0.055, 0.38, 0, 0.17, -0.05, coatDarkMat);
  addBlock(bodyGroup, 0.43, 0.04, 0.22, 0, 0.155, -0.08, coatDarkMat);
  // Subtle shoulder & haunch fur shading steps
  addBlock(bodyGroup, 0.53, 0.14, 0.16, 0, 0.03, 0.1, coatWarmMat);
  addBlock(bodyGroup, 0.47, 0.14, 0.15, 0, 0.01, -0.15, coatWarmMat);
  addBlock(bodyGroup, 0.36, 0.09, 0.44, 0, -0.115, 0.0, bellyMat);

  addBlock(bodyGroup, 0.42, 0.23, 0.14, 0, 0.03, 0.25, creamMat);
  addBlock(bodyGroup, 0.29, 0.15, 0.08, 0, 0.01, 0.31, creamMat);
  // Stepped chest ruff pixel tufts
  addBlock(bodyGroup, 0.18, 0.09, 0.05, 0, -0.03, 0.345, creamMat);
  addBlock(bodyGroup, 0.1, 0.06, 0.04, 0, -0.075, 0.355, creamMat);

  // Optional Dalmatian / spotted body spots
  const dalmatianSpotsGroup = new THREE.Group();
  addBlock(dalmatianSpotsGroup, 0.04, 0.09, 0.11, 0.252, 0.04, 0.1, coatDarkMat, false, false);
  addBlock(dalmatianSpotsGroup, 0.04, 0.08, 0.09, -0.252, 0.06, -0.1, coatDarkMat, false, false);
  addBlock(dalmatianSpotsGroup, 0.04, 0.07, 0.08, 0.235, -0.04, -0.16, coatDarkMat, false, false);
  addBlock(dalmatianSpotsGroup, 0.04, 0.08, 0.08, -0.242, -0.02, 0.14, coatDarkMat, false, false);
  addBlock(dalmatianSpotsGroup, 0.1, 0.03, 0.1, 0.08, 0.195, -0.12, coatDarkMat, false, false);
  addBlock(dalmatianSpotsGroup, 0.07, 0.03, 0.08, -0.1, 0.19, 0.04, coatDarkMat, false, false);
  addBlock(dalmatianSpotsGroup, 0.05, 0.05, 0.04, 0.16, -0.06, -0.275, coatDarkMat, false, false);
  dalmatianSpotsGroup.visible = false;
  bodyGroup.add(dalmatianSpotsGroup);

  // Collar + brass clasp + side rivet studs + dangling gold bell/tag pivot
  const collarGroup = new THREE.Group();
  addBlock(collarGroup, 0.52, 0.072, 0.145, 0, 0.11, 0.22, collarMat);
  addBlock(collarGroup, 0.045, 0.045, 0.035, 0.16, 0.11, 0.288, tagMat, false, false);
  addBlock(collarGroup, 0.045, 0.045, 0.035, -0.16, 0.11, 0.288, tagMat, false, false);
  addBlock(collarGroup, 0.055, 0.05, 0.04, 0, 0.075, 0.295, tagMat);

  const collarTagPivot = new THREE.Group();
  collarTagPivot.position.set(0, 0.068, 0.31);
  addBlock(collarTagPivot, 0.095, 0.095, 0.06, 0, -0.055, 0.01, tagMat);
  addBlock(collarTagPivot, 0.038, 0.038, 0.07, 0, -0.055, 0.012, creamMat, false, false);
  collarGroup.add(collarTagPivot);
  bodyGroup.add(collarGroup);

  // 3. Multi-Segment Tail (supports dog curved/curly/stubby AND cat thin upright tail)
  const tailBasePivot = new THREE.Group();
  tailBasePivot.position.set(0, 0.11, -0.27);
  bodyGroup.add(tailBasePivot);
  const tailBaseBlock = addBlock(tailBasePivot, 0.13, 0.15, 0.13, 0, 0.065, -0.03, coatMat);

  const tailMidPivot = new THREE.Group();
  tailMidPivot.position.set(0, 0.135, -0.04);
  tailMidPivot.rotation.x = 0.28;
  tailBasePivot.add(tailMidPivot);
  const tailMidBlock = addBlock(tailMidPivot, 0.12, 0.14, 0.12, 0, 0.06, -0.01, coatWarmMat);

  const tailTipPivot = new THREE.Group();
  tailTipPivot.position.set(0, 0.125, 0.01);
  tailTipPivot.rotation.x = 0.34;
  tailMidPivot.add(tailTipPivot);
  const tailTipBlock = addBlock(tailTipPivot, 0.135, 0.135, 0.135, 0, 0.055, 0.01, creamMat);

  // 4. Layered Expressive Head & Face
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.51, 0.25);
  scaleGroup.add(headGroup);

  addBlock(headGroup, 0.52, 0.42, 0.44, 0, 0.19, 0.02, coatMat);
  addBlock(headGroup, 0.43, 0.065, 0.36, 0, 0.415, 0.02, coatMat);
  // Subtle crown fur tuft & cheek fluff tufts
  addBlock(headGroup, 0.12, 0.04, 0.12, 0, 0.455, 0.04, coatWarmMat);
  addBlock(headGroup, 0.56, 0.18, 0.26, 0, 0.1, 0.08, creamMat);
  addBlock(headGroup, 0.055, 0.07, 0.12, 0.295, 0.11, 0.1, creamMat);
  addBlock(headGroup, 0.055, 0.07, 0.12, -0.295, 0.11, 0.1, creamMat);
  addBlock(headGroup, 0.1, 0.17, 0.045, 0, 0.25, 0.23, creamMat, false, false);

  // Dog snout + nose + freckles
  const dogMuzzleGroup = new THREE.Group();
  addBlock(dogMuzzleGroup, 0.28, 0.11, 0.14, 0, 0.11, 0.29, creamMat);
  addBlock(dogMuzzleGroup, 0.22, 0.05, 0.11, 0, 0.16, 0.285, creamMat);
  addBlock(dogMuzzleGroup, 0.115, 0.075, 0.06, 0, 0.148, 0.375, noseMat, false, false);
  // Nose highlight pixel speck + whisker freckles
  addBlock(dogMuzzleGroup, 0.028, 0.024, 0.02, -0.028, 0.168, 0.402, eyeShineMat, false, false);
  addBlock(dogMuzzleGroup, 0.02, 0.02, 0.02, 0.095, 0.115, 0.356, coatDarkMat, false, false);
  addBlock(dogMuzzleGroup, 0.02, 0.02, 0.02, 0.12, 0.098, 0.348, coatDarkMat, false, false);
  addBlock(dogMuzzleGroup, 0.02, 0.02, 0.02, -0.095, 0.115, 0.356, coatDarkMat, false, false);
  addBlock(dogMuzzleGroup, 0.02, 0.02, 0.02, -0.12, 0.098, 0.348, coatDarkMat, false, false);
  addBlock(dogMuzzleGroup, 0.026, 0.048, 0.03, 0, 0.088, 0.362, darkMat, false, false);
  addBlock(dogMuzzleGroup, 0.17, 0.05, 0.08, 0, 0.046, 0.312, darkMat, false, false);
  headGroup.add(dogMuzzleGroup);

  // Cat dainty muzzle, small nose & 3-per-side crisp whiskers
  const catMuzzleGroup = new THREE.Group();
  addBlock(catMuzzleGroup, 0.125, 0.075, 0.075, 0.066, 0.11, 0.258, creamMat);
  addBlock(catMuzzleGroup, 0.125, 0.075, 0.075, -0.066, 0.11, 0.258, creamMat);
  addBlock(catMuzzleGroup, 0.13, 0.04, 0.05, 0, 0.062, 0.244, creamMat);
  // Small triangular voxel cat nose
  addBlock(catMuzzleGroup, 0.068, 0.022, 0.032, 0, 0.16, 0.292, catNoseMat, false, false);
  addBlock(catMuzzleGroup, 0.044, 0.024, 0.034, 0, 0.142, 0.294, catNoseMat, false, false);
  addBlock(catMuzzleGroup, 0.018, 0.016, 0.014, -0.016, 0.162, 0.305, eyeShineMat, false, false);
  // Tiny ':3' cat mouth pixel accents
  addBlock(catMuzzleGroup, 0.022, 0.034, 0.02, 0, 0.106, 0.292, darkMat, false, false);
  addBlock(catMuzzleGroup, 0.08, 0.022, 0.024, 0, 0.084, 0.285, darkMat, false, false);
  // Crisp whiskers (3 each side)
  for (const side of [1, -1] as const) {
    const wTop = addBlock(catMuzzleGroup, 0.155, 0.014, 0.014, side * 0.21, 0.144, 0.258, whiskerMat, false, false);
    wTop.rotation.z = side * 0.16;
    const wMid = addBlock(catMuzzleGroup, 0.17, 0.014, 0.014, side * 0.22, 0.118, 0.262, whiskerMat, false, false);
    wMid.rotation.z = 0;
    const wBot = addBlock(catMuzzleGroup, 0.15, 0.014, 0.014, side * 0.205, 0.092, 0.256, whiskerMat, false, false);
    wBot.rotation.z = -side * 0.16;
  }
  catMuzzleGroup.visible = false;
  headGroup.add(catMuzzleGroup);

  addBlock(headGroup, 0.078, 0.055, 0.03, 0.21, 0.1, 0.242, blushMat, false, false);
  addBlock(headGroup, 0.078, 0.055, 0.03, -0.21, 0.1, 0.242, blushMat, false, false);

  // Head spots for Dalmatian coat
  const headSpotsGroup = new THREE.Group();
  addBlock(headSpotsGroup, 0.04, 0.08, 0.1, 0.255, 0.26, 0.05, coatDarkMat, false, false);
  addBlock(headSpotsGroup, 0.09, 0.04, 0.1, -0.1, 0.44, 0.02, coatDarkMat, false, false);
  addBlock(headSpotsGroup, 0.04, 0.055, 0.06, -0.255, 0.19, 0.09, coatDarkMat, false, false);
  addBlock(headSpotsGroup, 0.06, 0.05, 0.04, 0.15, 0.34, 0.225, coatDarkMat, false, false);
  headSpotsGroup.visible = false;
  headGroup.add(headSpotsGroup);

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.048, 0.23);
  addBlock(jawPivot, 0.25, 0.048, 0.13, 0, -0.017, 0.062, creamMat);
  addBlock(jawPivot, 0.14, 0.016, 0.028, 0, 0.004, 0.128, darkMat, false, false);
  headGroup.add(jawPivot);

  const tonguePivot = new THREE.Group();
  tonguePivot.position.set(0, -0.002, 0.112);
  tonguePivot.scale.set(1, 0.05, 1);
  tonguePivot.visible = false;
  addBlock(tonguePivot, 0.078, 0.1, 0.035, 0, -0.048, 0.015, tongueMat, false, false);
  jawPivot.add(tonguePivot);

  const makeEye = (x: number) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(x, 0.22, 0.242);
    addBlock(eyeGroup, 0.11, 0.11, 0.025, 0, 0, 0, eyeScleraMat, false, false);
    addBlock(eyeGroup, 0.085, 0.105, 0.035, 0, 0, 0.004, darkMat, false, false);
    addBlock(eyeGroup, 0.036, 0.04, 0.04, 0.018, 0.026, 0.008, eyeShineMat, false, false);
    addBlock(eyeGroup, 0.022, 0.022, 0.04, -0.018, -0.024, 0.008, eyeShineMat, false, false);
    headGroup.add(eyeGroup);
  };
  makeEye(0.14);
  makeEye(-0.14);

  const makeEyelid = (x: number): THREE.Group => {
    const lid = new THREE.Group();
    lid.position.set(x, 0.278, 0.252);
    addBlock(lid, 0.118, 0.1, 0.038, 0, -0.05, 0, coatMat, false, false);
    addBlock(lid, 0.118, 0.024, 0.042, 0, -0.102, 0.002, darkMat, false, false);
    lid.scale.y = 0.08;
    headGroup.add(lid);
    return lid;
  };
  const leftEyelid = makeEyelid(0.14);
  const rightEyelid = makeEyelid(-0.14);

  const leftBrow = addBlock(headGroup, 0.11, 0.038, 0.04, 0.142, 0.315, 0.252, coatDarkMat, false, false);
  const rightBrow = addBlock(headGroup, 0.11, 0.038, 0.04, -0.142, 0.315, 0.252, coatDarkMat, false, false);

  // Swappable 2-Segment Ears (floppy / pointy / long; cats always use pointy ears)
  const makeEar = (side: 1 | -1) => {
    const basePivot = new THREE.Group();
    basePivot.position.set(side * 0.23, 0.365, 0.01);
    basePivot.rotation.z = -side * 0.24;
    addBlock(basePivot, 0.125, 0.12, 0.145, side * 0.04, 0.03, 0, coatDarkMat);

    const tipPivot = new THREE.Group();
    tipPivot.position.set(side * 0.075, -0.01, 0.0);
    tipPivot.rotation.z = side * 0.16;

    // 1. Floppy ear tip (default dog)
    const floppyTip = new THREE.Group();
    addBlock(floppyTip, 0.095, 0.19, 0.13, side * 0.02, -0.085, 0.01, coatDarkMat);
    addBlock(floppyTip, 0.072, 0.05, 0.1, side * 0.02, -0.19, 0.01, coatWarmMat);
    addBlock(floppyTip, 0.04, 0.13, 0.08, -side * 0.025, -0.075, 0.02, earInnerMat, false, false);
    tipPivot.add(floppyTip);

    // 2. Pointy upright ear tip (dogs with pointy ears & all cats)
    const pointyTip = new THREE.Group();
    addBlock(pointyTip, 0.11, 0.13, 0.12, 0, 0.08, 0.0, coatDarkMat);
    addBlock(pointyTip, 0.075, 0.1, 0.09, 0, 0.17, 0.0, coatDarkMat);
    addBlock(pointyTip, 0.048, 0.045, 0.06, 0, 0.23, 0.0, coatWarmMat);
    addBlock(pointyTip, 0.06, 0.13, 0.04, 0, 0.09, 0.052, earInnerMat, false, false);
    pointyTip.visible = false;
    tipPivot.add(pointyTip);

    // 3. Long plush hound ear tip
    const longTip = new THREE.Group();
    addBlock(longTip, 0.115, 0.32, 0.155, side * 0.025, -0.15, 0.01, coatDarkMat);
    addBlock(longTip, 0.095, 0.08, 0.13, side * 0.025, -0.32, 0.01, coatWarmMat);
    addBlock(longTip, 0.07, 0.05, 0.1, side * 0.025, -0.37, 0.01, coatMat);
    addBlock(longTip, 0.04, 0.24, 0.08, -side * 0.03, -0.14, 0.02, earInnerMat, false, false);
    longTip.visible = false;
    tipPivot.add(longTip);

    basePivot.add(tipPivot);
    headGroup.add(basePivot);
    return { basePivot, tipPivot, floppyTip, pointyTip, longTip };
  };

  const leftEar = makeEar(1);
  const rightEar = makeEar(-1);

  // 5. Floating Mood Bubble
  const moodBubbleGroup = new THREE.Group();
  moodBubbleGroup.position.set(0, 1.36, 0.12);
  moodBubbleGroup.visible = false;
  rootGroup.add(moodBubbleGroup);

  addBlock(moodBubbleGroup, 0.4, 0.34, 0.06, 0, 0.04, 0, darkMat, false, false);
  addBlock(moodBubbleGroup, 0.34, 0.28, 0.07, 0, 0.04, 0.01, bubbleBgMat, false, false);
  addBlock(moodBubbleGroup, 0.08, 0.08, 0.06, 0, -0.15, 0, darkMat, false, false);

  const moodTreatIcon = new THREE.Group();
  addBlock(moodTreatIcon, 0.18, 0.06, 0.05, 0, 0.04, 0.05, moodBoneGoldMat, false, false);
  addBlock(moodTreatIcon, 0.06, 0.12, 0.05, -0.09, 0.04, 0.05, moodBoneGoldMat, false, false);
  addBlock(moodTreatIcon, 0.06, 0.12, 0.05, 0.09, 0.04, 0.05, moodBoneGoldMat, false, false);
  moodBubbleGroup.add(moodTreatIcon);

  const moodBallIcon = new THREE.Group();
  addBlock(moodBallIcon, 0.16, 0.16, 0.05, 0, 0.04, 0.05, moodBallRedMat, false, false);
  addBlock(moodBallIcon, 0.17, 0.05, 0.06, 0, 0.04, 0.05, bubbleBgMat, false, false);
  moodBubbleGroup.add(moodBallIcon);

  const setMoodIcon = (icon: PetMoodIcon) => {
    moodBubbleGroup.visible = icon !== 'none';
    moodTreatIcon.visible = icon === 'treat';
    moodBallIcon.visible = icon === 'ball';
  };

  const setSelected = (selected: boolean) => {
    selectionRing.visible = selected;
  };

  let currentSpecies: PetSpecies = 'dog';
  let currentEarStyle: EarStyle = 'floppy';
  let currentTailStyle: TailStyle = 'curved';
  let currentSizeScale = 1.0;

  const applyLookCustomization = (
    look: LookCustomization,
    species: PetSpecies = 'dog',
  ) => {
    currentSpecies = species;
    currentTailStyle = look.tail;
    const isCat = species === 'cat';

    // 1. Coat palette & contrast-aware cat whiskers
    const cp = COAT_PALETTES[look.coat];
    coatMat.color.set(cp.coat);
    coatDarkMat.color.set(cp.dark);
    coatWarmMat.color.set(cp.warm);
    bellyMat.color.set(cp.belly);
    creamMat.color.set(cp.cream);
    earInnerMat.color.set(cp.earInner);
    whiskerMat.color.set(cp.lightWhiskers ? '#F2ECE1' : '#352F29');
    dalmatianSpotsGroup.visible = cp.spots;
    headSpotsGroup.visible = cp.spots;

    // 2. Species muzzle & sleeker cat torso
    dogMuzzleGroup.visible = !isCat;
    catMuzzleGroup.visible = isCat;
    bodyGroup.scale.set(isCat ? 0.86 : 1.0, isCat ? 0.94 : 1.0, 1.0);
    jawPivot.position.set(0, 0.048, isCat ? 0.14 : 0.23);

    // 3. Ear shape (cats always keep pointy ears; dogs use chosen ear style)
    const effectiveEarStyle: EarStyle = isCat ? 'pointy' : look.ears;
    currentEarStyle = effectiveEarStyle;
    const isPointy = effectiveEarStyle === 'pointy';
    const isFloppy = effectiveEarStyle === 'floppy';
    const isLong = effectiveEarStyle === 'long';

    leftEar.floppyTip.visible = isFloppy;
    rightEar.floppyTip.visible = isFloppy;
    leftEar.pointyTip.visible = isPointy;
    rightEar.pointyTip.visible = isPointy;
    leftEar.longTip.visible = isLong;
    rightEar.longTip.visible = isLong;

    if (isPointy) {
      leftEar.basePivot.position.set(0.175, 0.415, 0.0);
      rightEar.basePivot.position.set(-0.175, 0.415, 0.0);
      leftEar.tipPivot.position.set(0.025, 0.03, 0.0);
      rightEar.tipPivot.position.set(-0.025, 0.03, 0.0);
    } else {
      leftEar.basePivot.position.set(0.23, 0.365, 0.01);
      rightEar.basePivot.position.set(-0.23, 0.365, 0.01);
      leftEar.tipPivot.position.set(0.075, -0.01, 0.0);
      rightEar.tipPivot.position.set(-0.075, -0.01, 0.0);
    }

    // 4. Tail shape (cat: thin upright tail; dog: thicker curved/curly/stubby)
    if (isCat) {
      tailBasePivot.position.set(0, 0.13, -0.25);
      tailMidPivot.position.set(0, 0.17, -0.01);
      tailTipPivot.position.set(0, 0.16, 0.0);

      if (look.tail === 'stubby') {
        tailBaseBlock.scale.set(0.068, 0.16, 0.068);
        tailBaseBlock.position.set(0, 0.08, -0.01);
        tailMidPivot.visible = true;
        tailMidBlock.scale.set(0.062, 0.11, 0.062);
        tailMidBlock.position.set(0, 0.055, 0);
        tailMidPivot.rotation.x = 0.08;
        tailTipPivot.visible = false;
      } else if (look.tail === 'curly') {
        tailBaseBlock.scale.set(0.068, 0.19, 0.068);
        tailBaseBlock.position.set(0, 0.09, -0.01);
        tailMidPivot.visible = true;
        tailMidBlock.scale.set(0.062, 0.18, 0.062);
        tailMidBlock.position.set(0, 0.085, 0);
        tailMidPivot.rotation.x = 0.18;
        tailTipPivot.visible = true;
        tailTipBlock.scale.set(0.058, 0.15, 0.058);
        tailTipBlock.position.set(0, 0.07, 0);
        tailTipPivot.rotation.x = 0.65;
      } else {
        // Classic thin upright cat tail with gentle top curve
        tailBaseBlock.scale.set(0.068, 0.2, 0.068);
        tailBaseBlock.position.set(0, 0.095, -0.01);
        tailMidPivot.visible = true;
        tailMidBlock.scale.set(0.062, 0.19, 0.062);
        tailMidBlock.position.set(0, 0.09, 0);
        tailMidPivot.rotation.x = -0.08;
        tailTipPivot.visible = true;
        tailTipBlock.scale.set(0.058, 0.15, 0.058);
        tailTipBlock.position.set(0, 0.07, 0);
        tailTipPivot.rotation.x = 0.26;
      }
    } else {
      tailBasePivot.position.set(0, 0.11, -0.27);
      tailMidPivot.position.set(0, 0.135, -0.04);
      tailTipPivot.position.set(0, 0.125, 0.01);
      tailBaseBlock.position.set(0, 0.065, -0.03);
      tailMidBlock.scale.set(0.12, 0.14, 0.12);
      tailMidBlock.position.set(0, 0.06, -0.01);
      tailTipPivot.visible = true;
      tailTipBlock.scale.set(0.135, 0.135, 0.135);
      tailTipBlock.position.set(0, 0.055, 0.01);

      if (look.tail === 'stubby') {
        tailBaseBlock.scale.set(0.145, 0.13, 0.145);
        tailMidPivot.visible = false;
      } else if (look.tail === 'curly') {
        tailBaseBlock.scale.set(0.13, 0.15, 0.13);
        tailMidPivot.visible = true;
        tailMidPivot.rotation.x = 0.88;
        tailTipPivot.rotation.x = 1.04;
      } else {
        tailBaseBlock.scale.set(0.13, 0.15, 0.13);
        tailMidPivot.visible = true;
        tailMidPivot.rotation.x = 0.28;
        tailTipPivot.rotation.x = 0.34;
      }
    }

    // 5. Collar & bell/tag
    if (look.collar === 'none') {
      collarGroup.visible = false;
    } else {
      collarGroup.visible = true;
      const col = COLLAR_PALETTES[look.collar];
      collarMat.color.set(col.band);
      tagMat.color.set(col.tag);
    }

    // 6. Overall pet size
    currentSizeScale = DOG_SIZE_SCALES[look.size];
  };

  return {
    rootGroup,
    scaleGroup,
    bodyGroup,
    collarTagPivot,
    headGroup,
    leftEarBasePivot: leftEar.basePivot,
    leftEarTipPivot: leftEar.tipPivot,
    rightEarBasePivot: rightEar.basePivot,
    rightEarTipPivot: rightEar.tipPivot,
    tailBasePivot,
    tailMidPivot,
    tailTipPivot,
    legFL,
    legFR,
    legBL,
    legBR,
    leftEyelid,
    rightEyelid,
    leftBrow,
    rightBrow,
    jawPivot,
    tonguePivot,
    shadowMesh,
    selectionRing,
    petHitBox,
    moodBubbleGroup,
    moodTreatIcon,
    moodBallIcon,
    setMoodIcon,
    setSelected,
    getSpecies: () => currentSpecies,
    getTailStyle: () => currentTailStyle,
    getEarStyle: () => currentEarStyle,
    getSizeScale: () => currentSizeScale,
    applyLookCustomization,
  };
}
