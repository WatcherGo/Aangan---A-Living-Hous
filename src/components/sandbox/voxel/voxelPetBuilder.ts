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
  setSpecies: (isCat: boolean, showTabby: boolean) => void;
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

interface CoatPalette {
  coat: string;
  dark: string;
  warm: string;
  belly: string;
  cream: string;
  earInner: string;
  spots: boolean;
  tabby: boolean;
}

const DOG_COAT_PALETTES: Record<CoatStyle, CoatPalette> = {
  apricot: {
    coat: '#D9822B',
    dark: '#B25E19',
    warm: '#E3943E',
    belly: '#EDD2A8',
    cream: '#F6F2E8',
    earInner: '#F2C3B2',
    spots: false,
    tabby: false,
  },
  cream: {
    coat: '#ECCE94',
    dark: '#C59E5E',
    warm: '#F2DAAD',
    belly: '#F7EAD0',
    cream: '#FFF9ED',
    earInner: '#F5CBC0',
    spots: false,
    tabby: false,
  },
  cocoa: {
    coat: '#7D4D30',
    dark: '#57331D',
    warm: '#965F3E',
    belly: '#C79F7A',
    cream: '#EFE2CF',
    earInner: '#D99E93',
    spots: false,
    tabby: false,
  },
  tuxedo: {
    coat: '#2F333B',
    dark: '#1D2026',
    warm: '#414652',
    belly: '#EDE9DF',
    cream: '#F6F2E8',
    earInner: '#D8A29C',
    spots: false,
    tabby: false,
  },
  dalmatian: {
    coat: '#F5F2EA',
    dark: '#2A2826',
    warm: '#EAE4D7',
    belly: '#FFFFFF',
    cream: '#FCFBF7',
    earInner: '#E7B0A8',
    spots: true,
    tabby: false,
  },
};

const CAT_COAT_PALETTES: Record<CoatStyle, CoatPalette> = {
  apricot: {
    coat: '#F27D31',
    dark: '#C44812',
    warm: '#F79A54',
    belly: '#FAD0A8',
    cream: '#FFF2E0',
    earInner: '#F6B8AA',
    spots: false,
    tabby: true,
  },
  cream: {
    coat: '#DFCBB5',
    dark: '#AD9478',
    warm: '#EBDBC9',
    belly: '#F4EAE0',
    cream: '#FFFDF8',
    earInner: '#F3C0B6',
    spots: false,
    tabby: true,
  },
  cocoa: {
    coat: '#AC7143',
    dark: '#633918',
    warm: '#C18657',
    belly: '#DBB592',
    cream: '#F5E7D6',
    earInner: '#E2A699',
    spots: false,
    tabby: true,
  },
  tuxedo: {
    coat: '#7392B5',
    dark: '#496689',
    warm: '#8CA8C7',
    belly: '#C7D6E6',
    cream: '#EEF3F8',
    earInner: '#E8B8C0',
    spots: false,
    tabby: true,
  },
  dalmatian: {
    coat: '#F8F6F0',
    dark: '#EA5C16',
    warm: '#F2EDE2',
    belly: '#FFFFFF',
    cream: '#FFFFFF',
    earInner: '#F6B8AA',
    spots: true,
    tabby: false,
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

const PET_SIZE_SCALES: Record<DogSizeStyle, number> = {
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

  // 1. Articulated 2-Segment Legs
  // Dog: taller sturdy puppy legs with white socks & claws
  // Cat: short stubby pixel-block corner legs flush with body sides & front/back (per reference!)
  const makeLeg = (dogX: number, dogZ: number, catX: number, catZ: number): VoxelLegRefs => {
    const hip = new THREE.Group();
    hip.position.set(dogX, 0.24, dogZ);

    const dogUpper = new THREE.Group();
    addBlock(dogUpper, 0.145, 0.115, 0.145, 0, -0.055, 0, coatMat);
    addBlock(dogUpper, 0.125, 0.04, 0.125, 0, 0.005, 0, coatWarmMat);
    hip.add(dogUpper);

    const catUpper = new THREE.Group();
    addBlock(catUpper, 0.105, 0.095, 0.105, 0, -0.035, 0, coatMat);
    catUpper.visible = false;
    hip.add(catUpper);

    const knee = new THREE.Group();
    knee.position.set(0, -0.105, 0);

    const dogLower = new THREE.Group();
    addBlock(dogLower, 0.125, 0.085, 0.125, 0, -0.04, 0, coatWarmMat);
    addBlock(dogLower, 0.15, 0.055, 0.17, 0, -0.105, 0.018, creamMat);
    addBlock(dogLower, 0.036, 0.036, 0.045, -0.048, -0.116, 0.105, creamMat);
    addBlock(dogLower, 0.036, 0.038, 0.05, 0, -0.116, 0.11, creamMat);
    addBlock(dogLower, 0.036, 0.036, 0.045, 0.048, -0.116, 0.105, creamMat);
    addBlock(dogLower, 0.022, 0.02, 0.024, -0.048, -0.124, 0.126, darkMat, false, false);
    addBlock(dogLower, 0.022, 0.02, 0.024, 0, -0.124, 0.132, darkMat, false, false);
    addBlock(dogLower, 0.022, 0.02, 0.024, 0.048, -0.124, 0.126, darkMat, false, false);
    addBlock(dogLower, 0.1, 0.018, 0.1, 0, -0.135, 0.025, bellyMat, false, false);
    knee.add(dogLower);

    const catLower = new THREE.Group();
    addBlock(catLower, 0.105, 0.102, 0.105, 0, -0.05, 0, coatMat);
    // Subtle tiny horizontal leg tabby stripe
    const catLegStripe = addBlock(
      catLower,
      0.112,
      0.028,
      0.112,
      0,
      -0.025,
      0,
      coatDarkMat,
      false,
      false,
    );
    // Crisp white paw bottom for tuxedo or light paw highlight
    addBlock(catLower, 0.105, 0.024, 0.114, 0, -0.088, 0.005, coatWarmMat);
    catLower.visible = false;
    knee.add(catLower);

    hip.add(knee);
    scaleGroup.add(hip);

    return {
      hip,
      knee,
      setSpecies: (isCat: boolean, showTabby: boolean) => {
        hip.position.set(isCat ? catX : dogX, isCat ? 0.18 : 0.24, isCat ? catZ : dogZ);
        knee.position.set(0, isCat ? -0.075 : -0.105, 0);
        dogUpper.visible = !isCat;
        dogLower.visible = !isCat;
        catUpper.visible = isCat;
        catLower.visible = isCat;
        catLegStripe.visible = isCat && showTabby;
      },
    };
  };

  const legFL = makeLeg(0.155, 0.19, 0.125, 0.145);
  const legFR = makeLeg(-0.155, 0.19, -0.125, 0.145);
  const legBL = makeLeg(0.145, -0.195, 0.125, -0.185);
  const legBR = makeLeg(-0.145, -0.195, -0.125, -0.185);

  // 2. Species-Specific Bodies
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.37, 0);
  scaleGroup.add(bodyGroup);

  const dogBodyGroup = new THREE.Group();
  addBlock(dogBodyGroup, 0.5, 0.32, 0.31, 0, 0.01, 0.12, coatMat);
  addBlock(dogBodyGroup, 0.44, 0.29, 0.29, 0, 0.0, -0.14, coatMat);
  addBlock(dogBodyGroup, 0.39, 0.055, 0.38, 0, 0.17, -0.05, coatDarkMat);
  addBlock(dogBodyGroup, 0.43, 0.04, 0.22, 0, 0.155, -0.08, coatDarkMat);
  addBlock(dogBodyGroup, 0.53, 0.14, 0.16, 0, 0.03, 0.1, coatWarmMat);
  addBlock(dogBodyGroup, 0.47, 0.14, 0.15, 0, 0.01, -0.15, coatWarmMat);
  addBlock(dogBodyGroup, 0.36, 0.09, 0.44, 0, -0.115, 0.0, bellyMat);
  addBlock(dogBodyGroup, 0.42, 0.23, 0.14, 0, 0.03, 0.25, creamMat);
  addBlock(dogBodyGroup, 0.29, 0.15, 0.08, 0, 0.01, 0.31, creamMat);
  addBlock(dogBodyGroup, 0.18, 0.09, 0.05, 0, -0.03, 0.345, creamMat);
  addBlock(dogBodyGroup, 0.1, 0.06, 0.04, 0, -0.075, 0.355, creamMat);

  const dalmatianSpotsGroup = new THREE.Group();
  addBlock(dalmatianSpotsGroup, 0.04, 0.09, 0.11, 0.252, 0.04, 0.1, coatDarkMat, false, false);
  addBlock(dalmatianSpotsGroup, 0.04, 0.08, 0.09, -0.252, 0.06, -0.1, coatDarkMat, false, false);
  addBlock(dalmatianSpotsGroup, 0.04, 0.07, 0.08, 0.235, -0.04, -0.16, coatDarkMat, false, false);
  addBlock(dalmatianSpotsGroup, 0.04, 0.08, 0.08, -0.242, -0.02, 0.14, coatDarkMat, false, false);
  addBlock(dalmatianSpotsGroup, 0.1, 0.03, 0.1, 0.08, 0.195, -0.12, coatDarkMat, false, false);
  addBlock(dalmatianSpotsGroup, 0.07, 0.03, 0.08, -0.1, 0.19, 0.04, coatDarkMat, false, false);
  addBlock(dalmatianSpotsGroup, 0.05, 0.05, 0.04, 0.16, -0.06, -0.275, coatDarkMat, false, false);
  dalmatianSpotsGroup.visible = false;
  dogBodyGroup.add(dalmatianSpotsGroup);
  bodyGroup.add(dogBodyGroup);

  // Cat compact voxel loaf body (narrower than head, level rectangular back, short legs underneath)
  const catBodyGroup = new THREE.Group();
  catBodyGroup.position.set(0, -0.1, -0.01);
  addBlock(catBodyGroup, 0.36, 0.25, 0.44, 0, 0, -0.01, coatMat);
  // Tuxedo white chest/belly bib (hidden on tabby unless tuxedo)
  const catTuxedoBib = new THREE.Group();
  addBlock(catTuxedoBib, 0.22, 0.18, 0.03, 0, -0.01, 0.205, creamMat, false, false);
  addBlock(catTuxedoBib, 0.22, 0.03, 0.34, 0, -0.118, -0.01, creamMat, false, false);
  catTuxedoBib.visible = false;
  catBodyGroup.add(catTuxedoBib);

  // Crisp tabby back & flank stripes (matching reference cats!)
  const catTabbyBodyGroup = new THREE.Group();
  addBlock(catTabbyBodyGroup, 0.372, 0.12, 0.042, 0, 0.065, 0.07, coatDarkMat, false, false);
  addBlock(catTabbyBodyGroup, 0.372, 0.13, 0.042, 0, 0.06, -0.03, coatDarkMat, false, false);
  addBlock(catTabbyBodyGroup, 0.372, 0.12, 0.042, 0, 0.065, -0.13, coatDarkMat, false, false);
  addBlock(catTabbyBodyGroup, 0.055, 0.025, 0.32, 0, 0.12, -0.03, coatDarkMat, false, false);
  catTabbyBodyGroup.visible = false;
  catBodyGroup.add(catTabbyBodyGroup);

  // Asymmetric calico / spotted saddle patch (matching bottom-right cat in reference!)
  const catSpotsBodyGroup = new THREE.Group();
  addBlock(catSpotsBodyGroup, 0.19, 0.03, 0.22, -0.085, 0.118, -0.06, coatDarkMat, false, false);
  addBlock(catSpotsBodyGroup, 0.03, 0.17, 0.2, -0.172, 0.045, -0.06, coatDarkMat, false, false);
  addBlock(catSpotsBodyGroup, 0.11, 0.03, 0.1, 0.09, 0.118, -0.15, coatDarkMat, false, false);
  catSpotsBodyGroup.visible = false;
  catBodyGroup.add(catSpotsBodyGroup);

  catBodyGroup.visible = false;
  bodyGroup.add(catBodyGroup);

  // Collar + tag
  const collarGroup = new THREE.Group();
  const dogCollarBandGroup = new THREE.Group();
  addBlock(dogCollarBandGroup, 0.52, 0.072, 0.145, 0, 0.11, 0.22, collarMat);
  addBlock(dogCollarBandGroup, 0.045, 0.045, 0.035, 0.16, 0.11, 0.288, tagMat, false, false);
  addBlock(dogCollarBandGroup, 0.045, 0.045, 0.035, -0.16, 0.11, 0.288, tagMat, false, false);
  addBlock(dogCollarBandGroup, 0.055, 0.05, 0.04, 0, 0.075, 0.295, tagMat);
  collarGroup.add(dogCollarBandGroup);

  // Cat snug neck collar line right behind the head seam (matches reference!)
  const catCollarBandGroup = new THREE.Group();
  addBlock(catCollarBandGroup, 0.378, 0.038, 0.065, 0, -0.085, 0.145, collarMat);
  catCollarBandGroup.visible = false;
  collarGroup.add(catCollarBandGroup);

  const collarTagPivot = new THREE.Group();
  collarTagPivot.position.set(0, 0.068, 0.31);
  const dogTagMesh = new THREE.Group();
  addBlock(dogTagMesh, 0.095, 0.095, 0.06, 0, -0.055, 0.01, tagMat);
  addBlock(dogTagMesh, 0.038, 0.038, 0.07, 0, -0.055, 0.012, creamMat, false, false);
  collarTagPivot.add(dogTagMesh);

  const catBellMesh = new THREE.Group();
  addBlock(catBellMesh, 0.052, 0.052, 0.045, 0, -0.025, 0.008, tagMat, false, false);
  catBellMesh.visible = false;
  collarTagPivot.add(catBellMesh);

  collarGroup.add(collarTagPivot);
  bodyGroup.add(collarGroup);

  // 3. Species-Specific Tails
  const tailBasePivot = new THREE.Group();
  tailBasePivot.position.set(0, 0.11, -0.27);
  bodyGroup.add(tailBasePivot);

  const dogTailBase = addBlock(tailBasePivot, 0.13, 0.15, 0.13, 0, 0.065, -0.03, coatMat);
  const catTailBaseGroup = new THREE.Group();
  addBlock(catTailBaseGroup, 0.086, 0.17, 0.086, 0, 0.08, -0.015, coatMat);
  const catTailRingBase = addBlock(
    catTailBaseGroup,
    0.092,
    0.044,
    0.092,
    0,
    0.1,
    -0.015,
    coatDarkMat,
    false,
    false,
  );
  catTailBaseGroup.visible = false;
  tailBasePivot.add(catTailBaseGroup);

  const tailMidPivot = new THREE.Group();
  tailMidPivot.position.set(0, 0.135, -0.04);
  tailMidPivot.rotation.x = 0.28;
  tailBasePivot.add(tailMidPivot);

  const dogTailMid = addBlock(tailMidPivot, 0.12, 0.14, 0.12, 0, 0.06, -0.01, coatWarmMat);
  const catTailMidGroup = new THREE.Group();
  addBlock(catTailMidGroup, 0.082, 0.16, 0.082, 0, 0.075, 0, coatMat);
  const catTailRingMid = addBlock(
    catTailMidGroup,
    0.088,
    0.044,
    0.088,
    0,
    0.09,
    0,
    coatDarkMat,
    false,
    false,
  );
  catTailMidGroup.visible = false;
  tailMidPivot.add(catTailMidGroup);

  const tailTipPivot = new THREE.Group();
  tailTipPivot.position.set(0, 0.125, 0.01);
  tailTipPivot.rotation.x = 0.34;
  tailMidPivot.add(tailTipPivot);

  const dogTailTip = addBlock(tailTipPivot, 0.135, 0.135, 0.135, 0, 0.055, 0.01, creamMat);
  const catTailTipGroup = new THREE.Group();
  addBlock(catTailTipGroup, 0.078, 0.115, 0.078, 0, 0.052, 0, coatWarmMat);
  const catTailRingTip = addBlock(
    catTailTipGroup,
    0.082,
    0.04,
    0.082,
    0,
    0.082,
    0,
    coatDarkMat,
    false,
    false,
  );
  catTailTipGroup.visible = false;
  tailTipPivot.add(catTailTipGroup);

  // 4. Species-Specific Heads
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.51, 0.25);
  scaleGroup.add(headGroup);

  // --- DOG HEAD ---
  const dogHeadGroup = new THREE.Group();
  addBlock(dogHeadGroup, 0.52, 0.42, 0.44, 0, 0.19, 0.02, coatMat);
  addBlock(dogHeadGroup, 0.43, 0.065, 0.36, 0, 0.415, 0.02, coatMat);
  addBlock(dogHeadGroup, 0.12, 0.04, 0.12, 0, 0.455, 0.04, coatWarmMat);
  addBlock(dogHeadGroup, 0.56, 0.18, 0.26, 0, 0.1, 0.08, creamMat);
  addBlock(dogHeadGroup, 0.055, 0.07, 0.12, 0.295, 0.11, 0.1, creamMat);
  addBlock(dogHeadGroup, 0.055, 0.07, 0.12, -0.295, 0.11, 0.1, creamMat);
  addBlock(dogHeadGroup, 0.1, 0.17, 0.045, 0, 0.25, 0.23, creamMat, false, false);
  addBlock(dogHeadGroup, 0.28, 0.11, 0.14, 0, 0.11, 0.29, creamMat);
  addBlock(dogHeadGroup, 0.22, 0.05, 0.11, 0, 0.16, 0.285, creamMat);
  addBlock(dogHeadGroup, 0.115, 0.075, 0.06, 0, 0.148, 0.375, noseMat, false, false);
  addBlock(dogHeadGroup, 0.028, 0.024, 0.02, -0.028, 0.168, 0.402, eyeShineMat, false, false);
  addBlock(dogHeadGroup, 0.02, 0.02, 0.02, 0.095, 0.115, 0.356, coatDarkMat, false, false);
  addBlock(dogHeadGroup, 0.02, 0.02, 0.02, 0.12, 0.098, 0.348, coatDarkMat, false, false);
  addBlock(dogHeadGroup, 0.02, 0.02, 0.02, -0.095, 0.115, 0.356, coatDarkMat, false, false);
  addBlock(dogHeadGroup, 0.02, 0.02, 0.02, -0.12, 0.098, 0.348, coatDarkMat, false, false);
  addBlock(dogHeadGroup, 0.026, 0.048, 0.03, 0, 0.088, 0.362, darkMat, false, false);
  addBlock(dogHeadGroup, 0.17, 0.05, 0.08, 0, 0.046, 0.312, darkMat, false, false);
  addBlock(dogHeadGroup, 0.078, 0.055, 0.03, 0.21, 0.1, 0.242, blushMat, false, false);
  addBlock(dogHeadGroup, 0.078, 0.055, 0.03, -0.21, 0.1, 0.242, blushMat, false, false);

  const headSpotsGroup = new THREE.Group();
  addBlock(headSpotsGroup, 0.04, 0.08, 0.1, 0.255, 0.26, 0.05, coatDarkMat, false, false);
  addBlock(headSpotsGroup, 0.09, 0.04, 0.1, -0.1, 0.44, 0.02, coatDarkMat, false, false);
  addBlock(headSpotsGroup, 0.04, 0.055, 0.06, -0.255, 0.19, 0.09, coatDarkMat, false, false);
  addBlock(headSpotsGroup, 0.06, 0.05, 0.04, 0.15, 0.34, 0.225, coatDarkMat, false, false);
  headSpotsGroup.visible = false;
  dogHeadGroup.add(headSpotsGroup);

  const makeDogEye = (x: number) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(x, 0.22, 0.242);
    addBlock(eyeGroup, 0.11, 0.11, 0.025, 0, 0, 0, eyeScleraMat, false, false);
    addBlock(eyeGroup, 0.085, 0.105, 0.035, 0, 0, 0.004, darkMat, false, false);
    addBlock(eyeGroup, 0.036, 0.04, 0.04, 0.018, 0.026, 0.008, eyeShineMat, false, false);
    addBlock(eyeGroup, 0.022, 0.022, 0.04, -0.018, -0.024, 0.008, eyeShineMat, false, false);
    dogHeadGroup.add(eyeGroup);
  };
  makeDogEye(0.14);
  makeDogEye(-0.14);
  headGroup.add(dogHeadGroup);

  // --- CAT HEAD (Reference Pixel-Art Cat: boxy wide flat-faced head, sits low on chest!) ---
  const catHeadGroup = new THREE.Group();
  catHeadGroup.position.set(0, -0.1, -0.05);
  // Wide boxy cat head (wider than torso, zero protruding snout!)
  addBlock(catHeadGroup, 0.48, 0.34, 0.32, 0, 0, 0, coatMat);

  // Tuxedo white chin/cheek highlight
  const catTuxedoFace = new THREE.Group();
  addBlock(catTuxedoFace, 0.28, 0.12, 0.025, 0, -0.085, 0.155, creamMat, false, false);
  catTuxedoFace.visible = false;
  catHeadGroup.add(catTuxedoFace);

  // Forehead 3 crisp tabby stripes + top-of-head stripe continuation
  const catHeadTabbyGroup = new THREE.Group();
  addBlock(catHeadTabbyGroup, 0.032, 0.09, 0.02, 0, 0.115, 0.158, coatDarkMat, false, false);
  addBlock(catHeadTabbyGroup, 0.032, 0.075, 0.02, 0.065, 0.12, 0.158, coatDarkMat, false, false);
  addBlock(catHeadTabbyGroup, 0.032, 0.075, 0.02, -0.065, 0.12, 0.158, coatDarkMat, false, false);
  addBlock(catHeadTabbyGroup, 0.036, 0.02, 0.16, 0, 0.166, 0.06, coatDarkMat, false, false);
  addBlock(catHeadTabbyGroup, 0.032, 0.02, 0.12, 0.065, 0.166, 0.07, coatDarkMat, false, false);
  addBlock(catHeadTabbyGroup, 0.032, 0.02, 0.12, -0.065, 0.166, 0.07, coatDarkMat, false, false);
  // Subtle side cheek stripes
  addBlock(catHeadTabbyGroup, 0.02, 0.028, 0.08, 0.236, -0.03, 0.04, coatDarkMat, false, false);
  addBlock(catHeadTabbyGroup, 0.02, 0.028, 0.08, -0.236, -0.03, 0.04, coatDarkMat, false, false);
  catHeadTabbyGroup.visible = false;
  catHeadGroup.add(catHeadTabbyGroup);

  // Asymmetric calico / spotted brow patch (matches bottom-right cat in reference!)
  const catHeadSpotsGroup = new THREE.Group();
  addBlock(catHeadSpotsGroup, 0.18, 0.13, 0.025, -0.14, 0.105, 0.155, coatDarkMat, false, false);
  addBlock(catHeadSpotsGroup, 0.19, 0.025, 0.18, -0.14, 0.164, 0.05, coatDarkMat, false, false);
  addBlock(catHeadSpotsGroup, 0.025, 0.14, 0.18, -0.235, 0.1, 0.05, coatDarkMat, false, false);
  catHeadSpotsGroup.visible = false;
  catHeadGroup.add(catHeadSpotsGroup);

  // Flat pixel cat eyes (crisp dark square + single white upper highlight pixel)
  const makeCatEye = (x: number) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(x, 0.015, 0.158);
    addBlock(eyeGroup, 0.07, 0.078, 0.022, 0, 0, 0, darkMat, false, false);
    addBlock(eyeGroup, 0.028, 0.028, 0.026, -0.016, 0.02, 0.002, eyeShineMat, false, false);
    catHeadGroup.add(eyeGroup);
  };
  makeCatEye(0.115);
  makeCatEye(-0.115);

  // Crisp flat inverted-T nose & mouth (matches reference cats exactly!)
  addBlock(catHeadGroup, 0.034, 0.05, 0.022, 0, -0.038, 0.158, darkMat, false, false);
  addBlock(catHeadGroup, 0.092, 0.028, 0.022, 0, -0.06, 0.158, darkMat, false, false);

  // Crisp white pixel whiskers sticking slightly past outer cheeks (2 per side, per reference!)
  for (const side of [1, -1] as const) {
    const wTop = addBlock(
      catHeadGroup,
      0.155,
      0.016,
      0.016,
      side * 0.245,
      -0.04,
      0.145,
      eyeShineMat,
      false,
      false,
    );
    wTop.rotation.z = side * 0.1;
    const wBot = addBlock(
      catHeadGroup,
      0.145,
      0.016,
      0.016,
      side * 0.24,
      -0.07,
      0.145,
      eyeShineMat,
      false,
      false,
    );
    wBot.rotation.z = -side * 0.08;
  }

  catHeadGroup.visible = false;
  headGroup.add(catHeadGroup);

  // Jaw & tongue (used by dog vocalizations / panting)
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

  // Movable eyelids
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

  // Swappable Ears
  // Dog: floppy / pointy / long
  // Cat: straight-up flush corner pixel-triangle ears (outer edge flush with head side walls!)
  const makeEar = (side: 1 | -1) => {
    const basePivot = new THREE.Group();
    basePivot.position.set(side * 0.23, 0.365, 0.01);
    basePivot.rotation.z = -side * 0.24;
    const dogBaseBlock = addBlock(basePivot, 0.125, 0.12, 0.145, side * 0.04, 0.03, 0, coatDarkMat);

    const tipPivot = new THREE.Group();
    tipPivot.position.set(side * 0.075, -0.01, 0.0);
    tipPivot.rotation.z = side * 0.16;

    const floppyTip = new THREE.Group();
    addBlock(floppyTip, 0.095, 0.19, 0.13, side * 0.02, -0.085, 0.01, coatDarkMat);
    addBlock(floppyTip, 0.072, 0.05, 0.1, side * 0.02, -0.19, 0.01, coatWarmMat);
    addBlock(floppyTip, 0.04, 0.13, 0.08, -side * 0.025, -0.075, 0.02, earInnerMat, false, false);
    tipPivot.add(floppyTip);

    const pointyTip = new THREE.Group();
    addBlock(pointyTip, 0.11, 0.13, 0.12, 0, 0.08, 0.0, coatDarkMat);
    addBlock(pointyTip, 0.075, 0.1, 0.09, 0, 0.17, 0.0, coatDarkMat);
    addBlock(pointyTip, 0.048, 0.045, 0.06, 0, 0.23, 0.0, coatWarmMat);
    addBlock(pointyTip, 0.06, 0.13, 0.04, 0, 0.09, 0.052, earInnerMat, false, false);
    pointyTip.visible = false;
    tipPivot.add(pointyTip);

    const longTip = new THREE.Group();
    addBlock(longTip, 0.115, 0.32, 0.155, side * 0.025, -0.15, 0.01, coatDarkMat);
    addBlock(longTip, 0.095, 0.08, 0.13, side * 0.025, -0.32, 0.01, coatWarmMat);
    addBlock(longTip, 0.07, 0.05, 0.1, side * 0.025, -0.37, 0.01, coatMat);
    addBlock(longTip, 0.04, 0.24, 0.08, -side * 0.03, -0.14, 0.02, earInnerMat, false, false);
    longTip.visible = false;
    tipPivot.add(longTip);

    // Reference voxel cat ear: outer face flush with side of head, stepped inward upward!
    const catTip = new THREE.Group();
    const catEarLower = addBlock(
      catTip,
      0.135,
      0.06,
      0.105,
      -side * 0.0675,
      0.028,
      0,
      coatMat,
    );
    const catEarUpper = addBlock(
      catTip,
      0.072,
      0.055,
      0.095,
      -side * 0.036,
      0.082,
      0,
      coatMat,
    );
    addBlock(
      catTip,
      0.058,
      0.046,
      0.026,
      -side * 0.062,
      0.024,
      0.044,
      earInnerMat,
      false,
      false,
    );
    catTip.visible = false;
    tipPivot.add(catTip);

    basePivot.add(tipPivot);
    headGroup.add(basePivot);
    return {
      basePivot,
      tipPivot,
      dogBaseBlock,
      floppyTip,
      pointyTip,
      longTip,
      catTip,
      catEarLower,
      catEarUpper,
    };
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

    // 1. Coat palette & pattern flags (separate cat vs dog palettes)
    const cp = (isCat ? CAT_COAT_PALETTES : DOG_COAT_PALETTES)[look.coat];
    coatMat.color.set(cp.coat);
    coatDarkMat.color.set(cp.dark);
    coatWarmMat.color.set(cp.warm);
    bellyMat.color.set(cp.belly);
    creamMat.color.set(cp.cream);
    earInnerMat.color.set(cp.earInner);

    // 2. Swap legs, body, head, eyelids, jaw, brows
    legFL.setSpecies(isCat, cp.tabby);
    legFR.setSpecies(isCat, cp.tabby);
    legBL.setSpecies(isCat, cp.tabby);
    legBR.setSpecies(isCat, cp.tabby);

    dogBodyGroup.visible = !isCat;
    catBodyGroup.visible = isCat;
    dalmatianSpotsGroup.visible = !isCat && cp.spots;
    catTabbyBodyGroup.visible = isCat && cp.tabby;
    catSpotsBodyGroup.visible = isCat && cp.spots;
    catTuxedoBib.visible = false;

    dogHeadGroup.visible = !isCat;
    catHeadGroup.visible = isCat;
    headSpotsGroup.visible = !isCat && cp.spots;
    catHeadTabbyGroup.visible = isCat && cp.tabby;
    catHeadSpotsGroup.visible = isCat && cp.spots;
    catTuxedoFace.visible = false;
    jawPivot.visible = !isCat;
    leftBrow.visible = !isCat;
    rightBrow.visible = !isCat;

    if (isCat) {
      // Align eyelids cleanly over cat eyes at (x=±0.115, y=-0.085, z=0.108) relative to headGroup
      leftEyelid.position.set(0.115, -0.043, 0.114);
      rightEyelid.position.set(-0.115, -0.043, 0.114);
      leftEyelid.scale.x = 0.64;
      rightEyelid.scale.x = 0.64;
    } else {
      leftEyelid.position.set(0.14, 0.278, 0.252);
      rightEyelid.position.set(-0.14, 0.278, 0.252);
      leftEyelid.scale.x = 1;
      rightEyelid.scale.x = 1;
    }

    // 3. Ears (cats: straight-up flush corner ears, right ear dark-patched on calico/spotted)
    const effectiveEarStyle: EarStyle = isCat ? 'pointy' : look.ears;
    currentEarStyle = effectiveEarStyle;

    leftEar.dogBaseBlock.visible = !isCat;
    rightEar.dogBaseBlock.visible = !isCat;
    leftEar.catTip.visible = isCat;
    rightEar.catTip.visible = isCat;
    rightEar.catEarLower.material = cp.spots ? coatDarkMat : coatMat;
    rightEar.catEarUpper.material = cp.spots ? coatDarkMat : coatMat;

    if (isCat) {
      leftEar.floppyTip.visible = false;
      rightEar.floppyTip.visible = false;
      leftEar.pointyTip.visible = false;
      rightEar.pointyTip.visible = false;
      leftEar.longTip.visible = false;
      rightEar.longTip.visible = false;
      leftEar.basePivot.position.set(0.24, 0.068, -0.065);
      rightEar.basePivot.position.set(-0.24, 0.068, -0.065);
      leftEar.tipPivot.position.set(0, 0, 0);
      rightEar.tipPivot.position.set(0, 0, 0);
    } else {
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
    }

    // 4. Tail (thick dog tail vs stepped upright ringed voxel cat tail)
    dogTailBase.visible = !isCat;
    dogTailMid.visible = !isCat && look.tail !== 'stubby';
    dogTailTip.visible = !isCat && look.tail !== 'stubby';

    catTailBaseGroup.visible = isCat;
    catTailMidGroup.visible = isCat && look.tail !== 'stubby';
    catTailTipGroup.visible = isCat && look.tail !== 'stubby';
    const showTailRings = cp.tabby || cp.spots;
    catTailRingBase.visible = showTailRings;
    catTailRingMid.visible = showTailRings;
    catTailRingTip.visible = showTailRings;

    if (isCat) {
      tailBasePivot.position.set(0, -0.02, -0.22);
      tailMidPivot.position.set(0, 0.155, -0.015);
      tailTipPivot.position.set(0, 0.145, 0);

      if (look.tail === 'stubby') {
        catTailBaseGroup.scale.set(1.1, 0.65, 1.1);
        tailMidPivot.visible = false;
      } else if (look.tail === 'curly') {
        catTailBaseGroup.scale.set(1, 1, 1);
        tailMidPivot.visible = true;
        tailMidPivot.rotation.x = 0.45;
        tailTipPivot.rotation.x = 0.72;
      } else {
        catTailBaseGroup.scale.set(1, 1, 1);
        tailMidPivot.visible = true;
        tailMidPivot.rotation.x = -0.14;
        tailTipPivot.rotation.x = 0.34;
      }
    } else {
      tailBasePivot.position.set(0, 0.11, -0.27);
      tailMidPivot.position.set(0, 0.135, -0.04);
      tailTipPivot.position.set(0, 0.125, 0.01);

      if (look.tail === 'stubby') {
        dogTailBase.scale.set(0.145, 0.13, 0.145);
        tailMidPivot.visible = false;
      } else if (look.tail === 'curly') {
        dogTailBase.scale.set(0.13, 0.15, 0.13);
        tailMidPivot.visible = true;
        tailMidPivot.rotation.x = 0.88;
        tailTipPivot.rotation.x = 1.04;
      } else {
        dogTailBase.scale.set(0.13, 0.15, 0.13);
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
      dogCollarBandGroup.visible = !isCat;
      catCollarBandGroup.visible = isCat;
      dogTagMesh.visible = !isCat;
      catBellMesh.visible = isCat;
      collarTagPivot.position.set(0, isCat ? -0.105 : 0.068, isCat ? 0.18 : 0.31);
      const col = COLLAR_PALETTES[look.collar];
      collarMat.color.set(col.band);
      tagMat.color.set(col.tag);
    }

    // 6. Overall size
    currentSizeScale = PET_SIZE_SCALES[look.size];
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
