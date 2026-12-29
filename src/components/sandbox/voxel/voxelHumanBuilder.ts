import * as THREE from 'three';
import {
  CharacterPose,
  FaceShape,
  HairStyle,
  HeightStyle,
  HumanAppearanceTraits,
} from '../../../types/family';
import { VoxelResourceTracker } from './voxelMaterials';

export interface VoxelHumanRefs {
  rootGroup: THREE.Group;
  hitBox: THREE.Mesh;
  applyTraits: (traits: HumanAppearanceTraits) => void;
  setSelected: (selected: boolean) => void;
  triggerWave: () => void;
  getHeadAnchorLocalY: () => number;
  update: (
    elapsedSec: number,
    dt: number,
    reducedMotion: boolean,
    isWalking?: boolean,
    pose?: CharacterPose,
  ) => void;
}

const HEIGHT_SCALES: Record<HeightStyle, number> = {
  short: 0.87,
  medium: 1.0,
  tall: 1.13,
};

function createToonGradientMap(tracker: VoxelResourceTracker): THREE.DataTexture {
  const data = new Uint8Array([
    126, 126, 126, 255,
    198, 198, 198, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tracker.textures.push(tex);
  return tex;
}

function makeNearestTex(
  tracker: VoxelResourceTracker,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    draw(ctx, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tracker.trackTexture(tex);
}

function createIndianTextures(tracker: VoxelResourceTracker) {
  // Neutral-base silk weave with small traditional diamond butti dots (tints cleanly with dressColor)
  const silkButti = makeNearestTex(
    tracker,
    16,
    (ctx, s) => {
      ctx.fillStyle = '#F7F7F7';
      ctx.fillRect(0, 0, s, s);
      // Fine silk crosshatch
      ctx.fillStyle = '#EEEEEE';
      for (let y = 0; y < s; y += 2) {
        ctx.fillRect(0, y, s, 1);
      }
      // Subtle woven gold-tinted diamond butti motif
      const drawButti = (cx: number, cy: number) => {
        ctx.fillStyle = '#FFF5CC';
        ctx.fillRect(cx, cy - 1, 1, 3);
        ctx.fillRect(cx - 1, cy, 3, 1);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(cx, cy, 1, 1);
      };
      drawButti(4, 4);
      drawButti(12, 12);
    },
    4,
    3,
  );

  // Ornate Banarasi / Kanjeevaram zari border strip
  const zariBorder = makeNearestTex(
    tracker,
    16,
    (ctx, s) => {
      ctx.fillStyle = '#E8AF30';
      ctx.fillRect(0, 0, s, s);
      // Temple triangle border + diamond filigree
      ctx.fillStyle = '#C98A1A';
      ctx.fillRect(0, 0, s, 2);
      ctx.fillRect(0, s - 2, s, 2);
      ctx.fillStyle = '#FFF2B2';
      for (let x = 0; x < s; x += 4) {
        ctx.fillRect(x + 1, 4, 2, 2);
        ctx.fillRect(x, 7, 4, 2);
        ctx.fillRect(x + 1, 10, 2, 2);
      }
      ctx.fillStyle = '#9F3224';
      for (let x = 2; x < s; x += 4) {
        ctx.fillRect(x, 7, 1, 2);
      }
    },
    6,
    1,
  );

  // Bandhani / dotted Indian dupatta weave
  const bandhani = makeNearestTex(
    tracker,
    16,
    (ctx, s) => {
      ctx.fillStyle = '#FBF8F2';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#FFFFFF';
      for (const [bx, by] of [
        [3, 3],
        [11, 3],
        [7, 9],
        [15, 9],
        [3, 14],
        [11, 14],
      ]) {
        ctx.fillRect(bx, by, 2, 2);
      }
      ctx.fillStyle = '#E5DFD3';
      for (let y = 0; y < s; y += 4) {
        ctx.fillRect(0, y, s, 1);
      }
    },
    3,
    3,
  );

  return { silkButti, zariBorder, bandhani };
}

function makeToonMat(
  tracker: VoxelResourceTracker,
  color: THREE.ColorRepresentation,
  gradientMap: THREE.DataTexture,
  map?: THREE.Texture,
): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({ color, gradientMap, map: map ?? null });
  tracker.materials.push(mat);
  return mat;
}

const _tmpColor = new THREE.Color();

interface HumanSharedAssets {
  gradientMap: THREE.DataTexture;
  textures: {
    silkButti: THREE.CanvasTexture;
    zariBorder: THREE.CanvasTexture;
    bandhani: THREE.CanvasTexture;
  };
  staticMats: {
    zariMat: THREE.MeshToonMaterial;
    goldMat: THREE.MeshToonMaterial;
    beltMat: THREE.MeshToonMaterial;
    shoeMat: THREE.MeshToonMaterial;
    soleMat: THREE.MeshToonMaterial;
    sandalMat: THREE.MeshToonMaterial;
    eyeWhiteMat: THREE.MeshToonMaterial;
    eyeDarkMat: THREE.MeshToonMaterial;
    eyeShineMat: THREE.MeshBasicMaterial;
    blushMat: THREE.MeshToonMaterial;
    bindiMat: THREE.MeshBasicMaterial;
    jasmineMat: THREE.MeshToonMaterial;
    shadowMat: THREE.MeshBasicMaterial;
    selBarMat: THREE.MeshBasicMaterial;
    hitBoxMat: THREE.MeshBasicMaterial;
  };
  geos: {
    shadowGeo: THREE.CircleGeometry;
    selEdgeGeo: THREE.PlaneGeometry;
    hitBoxGeo: THREE.BoxGeometry;
    soleGeo: THREE.CylinderGeometry;
    shoeGeo: THREE.CapsuleGeometry;
    toeCapGeo: THREE.SphereGeometry;
    mojariTipGeo: THREE.ConeGeometry;
    legGeo: THREE.CapsuleGeometry;
    ankleGeo: THREE.CylinderGeometry;
    payalGeo: THREE.TorusGeometry;
    hipGeo: THREE.SphereGeometry;
    beltGeo: THREE.TorusGeometry;
    buckleGeo: THREE.CapsuleGeometry;
    torsoGeo: THREE.CapsuleGeometry;
    neckChainGeo: THREE.TorusGeometry;
    pendantGeo: THREE.SphereGeometry;
    collarWingGeo: THREE.CapsuleGeometry;
    shirtCollarBackGeo: THREE.TorusGeometry;
    buttonGeo: THREE.SphereGeometry;
    pocketGeo: THREE.CapsuleGeometry;
    sareeBlouseGeo: THREE.CapsuleGeometry;
    blouseNeckGeo: THREE.TorusGeometry;
    midriffBandGeo: THREE.CylinderGeometry;
    sareeSkirtGeo: THREE.CylinderGeometry;
    pleatGeo: THREE.CapsuleGeometry;
    sareeWaistGeo: THREE.TorusGeometry;
    kamarbandhGeo: THREE.TorusGeometry;
    sareeBorderGeo: THREE.CylinderGeometry;
    palluFrontGeo: THREE.CapsuleGeometry;
    zariEdgeGeo: THREE.CapsuleGeometry;
    palluPinGeo: THREE.SphereGeometry;
    palluShoulderGeo: THREE.SphereGeometry;
    palluTailGeo: THREE.CapsuleGeometry;
    palluTailBorderGeo: THREE.BoxGeometry;
    kurtiSkirtGeo: THREE.CylinderGeometry;
    kaliGeo: THREE.CapsuleGeometry;
    kurtiYokeGeo: THREE.CylinderGeometry;
    kurtiCollarGeo: THREE.TorusGeometry;
    kurtiHemGeo: THREE.CylinderGeometry;
    dupattaScarfGeo: THREE.TorusGeometry;
    dupattaEndGeo: THREE.CapsuleGeometry;
    tasselGeo: THREE.ConeGeometry;
    kurtaSkirtGeo: THREE.CylinderGeometry;
    kurtaMandarinGeo: THREE.CylinderGeometry;
    kurtaPlacketGeo: THREE.CapsuleGeometry;
    kurtaHemGeo: THREE.CylinderGeometry;
    stoleFrontGeo: THREE.CapsuleGeometry;
    stoleShoulderGeo: THREE.SphereGeometry;
    stoleZariGeo: THREE.BoxGeometry;
    shoulderGeo: THREE.SphereGeometry;
    shortSleeveGeo: THREE.CapsuleGeometry;
    longSleeveGeo: THREE.CapsuleGeometry;
    cuffGeo: THREE.TorusGeometry;
    forearmGeo: THREE.CapsuleGeometry;
    bangleGeo: THREE.TorusGeometry;
    handGeo: THREE.SphereGeometry;
    neckGeo: THREE.CylinderGeometry;
    headGeo: THREE.SphereGeometry;
    cheekGeo: THREE.SphereGeometry;
    ovalChinGeo: THREE.SphereGeometry;
    jawBarGeo: THREE.CapsuleGeometry;
    jawCornerGeo: THREE.SphereGeometry;
    earGeo: THREE.SphereGeometry;
    jhumkaBellGeo: THREE.ConeGeometry;
    jhumkaPearlGeo: THREE.SphereGeometry;
    noseGeo: THREE.SphereGeometry;
    bindiGeo: THREE.SphereGeometry;
    blushGeo: THREE.SphereGeometry;
    smileGeo: THREE.TorusGeometry;
    scleraGeo: THREE.SphereGeometry;
    pupilGeo: THREE.SphereGeometry;
    glintGeo: THREE.SphereGeometry;
    lidGeo: THREE.SphereGeometry;
    lashGeo: THREE.CapsuleGeometry;
    browGeo: THREE.CapsuleGeometry;
    longBackGeo: THREE.CapsuleGeometry;
    sideLockGeo: THREE.CapsuleGeometry;
    hairBandGeo: THREE.TorusGeometry;
    petalGeo: THREE.SphereGeometry;
    getPuffGeo: (radius: number) => THREE.SphereGeometry;
  };
  getPaletteToonMat: (
    slot: string,
    color: THREE.ColorRepresentation,
    map?: THREE.Texture,
  ) => THREE.MeshToonMaterial;
}

const sharedAssetsByTracker = new WeakMap<VoxelResourceTracker, HumanSharedAssets>();

function getHumanSharedAssets(tracker: VoxelResourceTracker): HumanSharedAssets {
  const existing = sharedAssetsByTracker.get(tracker);
  if (existing) {
    return existing;
  }

  const gradientMap = createToonGradientMap(tracker);
  const textures = createIndianTextures(tracker);
  const track = <T extends THREE.BufferGeometry>(geo: T): T => tracker.trackGeometry(geo);
  const trackBasicMat = (params: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial => {
    const mat = new THREE.MeshBasicMaterial(params);
    tracker.materials.push(mat);
    return mat;
  };

  const staticMats = {
    zariMat: makeToonMat(tracker, '#FFFFFF', gradientMap, textures.zariBorder),
    goldMat: makeToonMat(tracker, '#E8AF30', gradientMap),
    beltMat: makeToonMat(tracker, '#36271E', gradientMap),
    shoeMat: makeToonMat(tracker, '#2D2724', gradientMap),
    soleMat: makeToonMat(tracker, '#F3EEE3', gradientMap),
    sandalMat: makeToonMat(tracker, '#7A4C2E', gradientMap),
    eyeWhiteMat: makeToonMat(tracker, '#FAF7F0', gradientMap),
    eyeDarkMat: makeToonMat(tracker, '#1E1B18', gradientMap),
    eyeShineMat: trackBasicMat({ color: '#FFFFFF' }),
    blushMat: makeToonMat(tracker, '#E88D84', gradientMap),
    bindiMat: trackBasicMat({ color: '#B92B27' }),
    jasmineMat: makeToonMat(tracker, '#FFFDF5', gradientMap),
    shadowMat: trackBasicMat({
      color: '#1D1B18',
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
    selBarMat: trackBasicMat({
      color: '#F4B41B',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    }),
    hitBoxMat: trackBasicMat({ visible: false }),
  };

  const puffGeoMap = new Map<number, THREE.SphereGeometry>();
  const getPuffGeo = (radius: number): THREE.SphereGeometry => {
    const key = Math.round(radius * 1000);
    let geo = puffGeoMap.get(key);
    if (!geo) {
      geo = track(new THREE.SphereGeometry(radius, 18, 14));
      puffGeoMap.set(key, geo);
    }
    return geo;
  };

  const geos = {
    shadowGeo: track(new THREE.CircleGeometry(0.36, 24)),
    selEdgeGeo: track(new THREE.PlaneGeometry(0.92, 0.075)),
    hitBoxGeo: track(new THREE.BoxGeometry(0.92, 1.72, 0.78)),
    soleGeo: track(new THREE.CylinderGeometry(0.072, 0.076, 0.026, 16)),
    shoeGeo: track(new THREE.CapsuleGeometry(0.066, 0.072, 8, 14)),
    toeCapGeo: track(new THREE.SphereGeometry(0.058, 12, 10)),
    mojariTipGeo: track(new THREE.ConeGeometry(0.032, 0.065, 10)),
    legGeo: track(new THREE.CapsuleGeometry(0.066, 0.2, 8, 16)),
    ankleGeo: track(new THREE.CylinderGeometry(0.048, 0.048, 0.055, 14)),
    payalGeo: track(new THREE.TorusGeometry(0.052, 0.009, 8, 16)),
    hipGeo: track(new THREE.SphereGeometry(0.185, 20, 14)),
    beltGeo: track(new THREE.TorusGeometry(0.175, 0.024, 8, 24)),
    buckleGeo: track(new THREE.CapsuleGeometry(0.018, 0.026, 6, 8)),
    torsoGeo: track(new THREE.CapsuleGeometry(0.172, 0.19, 10, 20)),
    neckChainGeo: track(new THREE.TorusGeometry(0.098, 0.011, 8, 22, Math.PI * 1.15)),
    pendantGeo: track(new THREE.SphereGeometry(0.02, 10, 10)),
    collarWingGeo: track(new THREE.CapsuleGeometry(0.018, 0.068, 6, 10)),
    shirtCollarBackGeo: track(new THREE.TorusGeometry(0.088, 0.02, 8, 20)),
    buttonGeo: track(new THREE.SphereGeometry(0.013, 8, 8)),
    pocketGeo: track(new THREE.CapsuleGeometry(0.024, 0.022, 4, 8)),
    sareeBlouseGeo: track(new THREE.CapsuleGeometry(0.168, 0.12, 10, 20)),
    blouseNeckGeo: track(new THREE.TorusGeometry(0.086, 0.015, 8, 20)),
    midriffBandGeo: track(new THREE.CylinderGeometry(0.148, 0.156, 0.055, 20)),
    sareeSkirtGeo: track(new THREE.CylinderGeometry(0.185, 0.272, 0.49, 28)),
    pleatGeo: track(new THREE.CapsuleGeometry(0.02, 0.4, 6, 10)),
    sareeWaistGeo: track(new THREE.TorusGeometry(0.19, 0.038, 10, 24)),
    kamarbandhGeo: track(new THREE.TorusGeometry(0.196, 0.011, 8, 24)),
    sareeBorderGeo: track(new THREE.CylinderGeometry(0.258, 0.276, 0.08, 28)),
    palluFrontGeo: track(new THREE.CapsuleGeometry(0.075, 0.35, 8, 14)),
    zariEdgeGeo: track(new THREE.CapsuleGeometry(0.016, 0.35, 6, 10)),
    palluPinGeo: track(new THREE.SphereGeometry(0.02, 10, 10)),
    palluShoulderGeo: track(new THREE.SphereGeometry(0.09, 14, 12)),
    palluTailGeo: track(new THREE.CapsuleGeometry(0.082, 0.36, 8, 12)),
    palluTailBorderGeo: track(new THREE.BoxGeometry(0.165, 0.07, 0.05)),
    kurtiSkirtGeo: track(new THREE.CylinderGeometry(0.174, 0.282, 0.42, 28)),
    kaliGeo: track(new THREE.CapsuleGeometry(0.018, 0.35, 6, 8)),
    kurtiYokeGeo: track(new THREE.CylinderGeometry(0.108, 0.082, 0.15, 16)),
    kurtiCollarGeo: track(new THREE.TorusGeometry(0.088, 0.019, 8, 20)),
    kurtiHemGeo: track(new THREE.CylinderGeometry(0.268, 0.285, 0.055, 28)),
    dupattaScarfGeo: track(new THREE.TorusGeometry(0.158, 0.038, 8, 22, Math.PI * 1.15)),
    dupattaEndGeo: track(new THREE.CapsuleGeometry(0.038, 0.24, 6, 10)),
    tasselGeo: track(new THREE.ConeGeometry(0.028, 0.05, 8)),
    kurtaSkirtGeo: track(new THREE.CylinderGeometry(0.192, 0.232, 0.36, 24)),
    kurtaMandarinGeo: track(new THREE.CylinderGeometry(0.088, 0.092, 0.055, 18, 1, true)),
    kurtaPlacketGeo: track(new THREE.CapsuleGeometry(0.028, 0.2, 6, 10)),
    kurtaHemGeo: track(new THREE.CylinderGeometry(0.224, 0.234, 0.045, 24)),
    stoleFrontGeo: track(new THREE.CapsuleGeometry(0.05, 0.3, 8, 12)),
    stoleShoulderGeo: track(new THREE.SphereGeometry(0.068, 12, 10)),
    stoleZariGeo: track(new THREE.BoxGeometry(0.11, 0.045, 0.036)),
    shoulderGeo: track(new THREE.SphereGeometry(0.064, 14, 12)),
    shortSleeveGeo: track(new THREE.CapsuleGeometry(0.058, 0.055, 8, 14)),
    longSleeveGeo: track(new THREE.CapsuleGeometry(0.056, 0.135, 8, 14)),
    cuffGeo: track(new THREE.TorusGeometry(0.056, 0.013, 8, 16)),
    forearmGeo: track(new THREE.CapsuleGeometry(0.048, 0.075, 8, 12)),
    bangleGeo: track(new THREE.TorusGeometry(0.052, 0.01, 8, 16)),
    handGeo: track(new THREE.SphereGeometry(0.056, 14, 12)),
    neckGeo: track(new THREE.CylinderGeometry(0.068, 0.08, 0.095, 16)),
    headGeo: track(new THREE.SphereGeometry(0.285, 28, 22)),
    cheekGeo: track(new THREE.SphereGeometry(0.14, 16, 12)),
    ovalChinGeo: track(new THREE.SphereGeometry(0.155, 20, 14)),
    jawBarGeo: track(new THREE.CapsuleGeometry(0.105, 0.22, 10, 16)),
    jawCornerGeo: track(new THREE.SphereGeometry(0.12, 16, 12)),
    earGeo: track(new THREE.SphereGeometry(0.056, 14, 12)),
    jhumkaBellGeo: track(new THREE.ConeGeometry(0.028, 0.04, 10)),
    jhumkaPearlGeo: track(new THREE.SphereGeometry(0.015, 8, 8)),
    noseGeo: track(new THREE.SphereGeometry(0.024, 12, 10)),
    bindiGeo: track(new THREE.SphereGeometry(0.017, 12, 10)),
    blushGeo: track(new THREE.SphereGeometry(0.042, 12, 10)),
    smileGeo: track(new THREE.TorusGeometry(0.038, 0.0085, 8, 16, Math.PI)),
    scleraGeo: track(new THREE.SphereGeometry(0.056, 16, 12)),
    pupilGeo: track(new THREE.SphereGeometry(0.046, 16, 12)),
    glintGeo: track(new THREE.SphereGeometry(0.016, 10, 8)),
    lidGeo: track(new THREE.SphereGeometry(0.062, 14, 10)),
    lashGeo: track(new THREE.CapsuleGeometry(0.009, 0.058, 4, 8)),
    browGeo: track(new THREE.CapsuleGeometry(0.011, 0.052, 4, 8)),
    longBackGeo: track(new THREE.CapsuleGeometry(0.24, 0.34, 10, 18)),
    sideLockGeo: track(new THREE.CapsuleGeometry(0.075, 0.26, 8, 14)),
    hairBandGeo: track(new THREE.TorusGeometry(0.098, 0.022, 8, 16)),
    petalGeo: track(new THREE.SphereGeometry(0.025, 8, 8)),
    getPuffGeo,
  };

  const paletteMats = new Map<string, THREE.MeshToonMaterial>();
  const getPaletteToonMat = (
    slot: string,
    color: THREE.ColorRepresentation,
    map?: THREE.Texture,
  ): THREE.MeshToonMaterial => {
    const hex = _tmpColor.set(color).getHexString();
    const key = `${slot}:${hex}`;
    let mat = paletteMats.get(key);
    if (!mat) {
      mat = makeToonMat(tracker, `#${hex}`, gradientMap, map);
      paletteMats.set(key, mat);
    }
    return mat;
  };

  const shared: HumanSharedAssets = {
    gradientMap,
    textures,
    staticMats,
    geos,
    getPaletteToonMat,
  };
  sharedAssetsByTracker.set(tracker, shared);
  return shared;
}

/**
 * Smooth rounded chibi character builder (MeshToonMaterial) with detailed
 * Indian outfits (Kanjeevaram-style saree with pleats & zari pallu, embroidered
 * kurti with dupatta & jhumkas, kurta with mandarin collar & stole, plus
 * smart casual shirt-pants).
 * Shares geometries, textures, and matching materials across all characters in a room.
 */
export function buildVoxelHuman(
  tracker: VoxelResourceTracker,
  initialTraits: HumanAppearanceTraits,
): VoxelHumanRefs {
  const rootGroup = new THREE.Group();
  const scaleGroup = new THREE.Group();
  rootGroup.add(scaleGroup);

  const shared = getHumanSharedAssets(tracker);
  const { geos, staticMats, textures } = shared;
  const {
    zariMat,
    goldMat,
    beltMat,
    shoeMat,
    soleMat,
    sandalMat,
    eyeWhiteMat,
    eyeDarkMat,
    eyeShineMat,
    blushMat,
    bindiMat,
    jasmineMat,
    shadowMat,
    selBarMat,
    hitBoxMat,
  } = staticMats;

  let skinMat = shared.getPaletteToonMat('skin', initialTraits.skinTone);
  let hairMat = shared.getPaletteToonMat('hair', initialTraits.hairColor);
  let topMat = shared.getPaletteToonMat('topSilk', initialTraits.dressColor, textures.silkButti);
  let plainTopMat = shared.getPaletteToonMat('topPlain', initialTraits.dressColor);
  let blouseMat = shared.getPaletteToonMat('blouse', initialTraits.dressColor);
  let bottomMat = shared.getPaletteToonMat('bottomSilk', '#2C3442', textures.silkButti);
  let pantPlainMat = shared.getPaletteToonMat('pantPlain', '#2C3442');
  let dupattaMat = shared.getPaletteToonMat('dupatta', '#F3E5C8', textures.bandhani);

  const skinMeshes: THREE.Mesh[] = [];
  const hairMeshes: THREE.Mesh[] = [];
  const topMeshes: THREE.Mesh[] = [];
  const plainTopMeshes: THREE.Mesh[] = [];
  const blouseMeshes: THREE.Mesh[] = [];
  const bottomMeshes: THREE.Mesh[] = [];
  const pantPlainMeshes: THREE.Mesh[] = [];
  const dupattaMeshes: THREE.Mesh[] = [];

  // Ground contact shadow
  const shadowMesh = new THREE.Mesh(geos.shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.009;
  rootGroup.add(shadowMesh);

  // Crisp pixel selection ring (matches pet selection ring exactly)
  const selectionRing = new THREE.Group();
  const selN = new THREE.Mesh(geos.selEdgeGeo, selBarMat);
  selN.rotation.x = -Math.PI / 2;
  selN.position.set(0, 0.015, -0.44);
  const selS = new THREE.Mesh(geos.selEdgeGeo, selBarMat);
  selS.rotation.x = -Math.PI / 2;
  selS.position.set(0, 0.015, 0.44);
  const selE = new THREE.Mesh(geos.selEdgeGeo, selBarMat);
  selE.rotation.x = -Math.PI / 2;
  selE.rotation.z = Math.PI / 2;
  selE.position.set(0.44, 0.015, 0);
  const selW = new THREE.Mesh(geos.selEdgeGeo, selBarMat);
  selW.rotation.x = -Math.PI / 2;
  selW.rotation.z = Math.PI / 2;
  selW.position.set(-0.44, 0.015, 0);
  selectionRing.add(selN, selS, selE, selW);
  selectionRing.visible = false;
  rootGroup.add(selectionRing);

  // Tap hitbox for wave reaction
  const hitBox = new THREE.Mesh(geos.hitBoxGeo, hitBoxMat);
  hitBox.position.set(0, 0.86, 0);
  hitBox.userData.isHumanAvatar = true;
  rootGroup.add(hitBox);

  // 1. Footwear & Legs (Hip-pivoted for walking animation; Sneakers vs Curled-Toe Mojari + Payal Anklets)
  const HIP_Y = 0.38;
  const legSneakerGroups: THREE.Group[] = [];
  const legTraditionalGroups: THREE.Group[] = [];
  const legMeshes: THREE.Mesh[] = [];
  const ankleMeshes: THREE.Mesh[] = [];
  const payalMeshes: THREE.Mesh[] = [];

  const makeLeg = (side: 1 | -1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.102, HIP_Y, 0);
    scaleGroup.add(legPivot);

    const legSneakerGroup = new THREE.Group();
    const legTraditionalGroup = new THREE.Group();
    legPivot.add(legSneakerGroup);
    legPivot.add(legTraditionalGroup);
    legSneakerGroups.push(legSneakerGroup);
    legTraditionalGroups.push(legTraditionalGroup);

    // Sneakers (shirt-pants)
    const sole = new THREE.Mesh(geos.soleGeo, soleMat);
    sole.scale.set(1, 1, 1.32);
    sole.position.set(0, 0.013 - HIP_Y, 0.024);
    sole.castShadow = true;
    legSneakerGroup.add(sole);

    const shoe = new THREE.Mesh(geos.shoeGeo, shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, 0.062 - HIP_Y, 0.022);
    shoe.castShadow = true;
    legSneakerGroup.add(shoe);

    const cap = new THREE.Mesh(geos.toeCapGeo, soleMat);
    cap.scale.set(1.02, 0.65, 0.85);
    cap.position.set(0, 0.052 - HIP_Y, 0.088);
    legSneakerGroup.add(cap);

    // Traditional Indian Mojari / Jutti with curled toe
    const mojariSole = new THREE.Mesh(geos.soleGeo, sandalMat);
    mojariSole.scale.set(0.95, 0.85, 1.28);
    mojariSole.position.set(0, 0.012 - HIP_Y, 0.024);
    mojariSole.castShadow = true;
    legTraditionalGroup.add(mojariSole);

    const mojariUpper = new THREE.Mesh(geos.shoeGeo, zariMat);
    mojariUpper.rotation.x = Math.PI / 2;
    mojariUpper.scale.set(0.94, 0.72, 0.94);
    mojariUpper.position.set(0, 0.045 - HIP_Y, 0.032);
    mojariUpper.castShadow = true;
    legTraditionalGroup.add(mojariUpper);

    const mojariCurl = new THREE.Mesh(geos.mojariTipGeo, goldMat);
    mojariCurl.rotation.x = -0.35;
    mojariCurl.position.set(0, 0.066 - HIP_Y, 0.102);
    legTraditionalGroup.add(mojariCurl);

    const ankle = new THREE.Mesh(geos.ankleGeo, skinMat);
    ankle.position.set(0, 0.084 - HIP_Y, 0);
    legPivot.add(ankle);
    ankleMeshes.push(ankle);
    skinMeshes.push(ankle);

    const payal = new THREE.Mesh(geos.payalGeo, goldMat);
    payal.rotation.x = Math.PI / 2;
    payal.position.set(0, 0.072 - HIP_Y, 0);
    legPivot.add(payal);
    payalMeshes.push(payal);

    const leg = new THREE.Mesh(geos.legGeo, pantPlainMat);
    leg.position.set(0, 0.25 - HIP_Y, 0);
    leg.castShadow = true;
    leg.receiveShadow = true;
    legPivot.add(leg);
    legMeshes.push(leg);
    pantPlainMeshes.push(leg);

    return legPivot;
  };
  const leftLegPivot = makeLeg(1);
  const rightLegPivot = makeLeg(-1);

  // Trousers waist + Belt & Buckle (shirt-pants)
  const pantsWaistGroup = new THREE.Group();
  const hipMesh = new THREE.Mesh(geos.hipGeo, pantPlainMat);
  hipMesh.scale.set(1.04, 0.64, 0.9);
  hipMesh.position.set(0, 0.42, 0);
  hipMesh.castShadow = true;
  pantsWaistGroup.add(hipMesh);
  pantPlainMeshes.push(hipMesh);

  const beltMesh = new THREE.Mesh(geos.beltGeo, beltMat);
  beltMesh.rotation.x = Math.PI / 2;
  beltMesh.scale.set(1.05, 0.92, 1);
  beltMesh.position.set(0, 0.475, 0);
  pantsWaistGroup.add(beltMesh);

  const buckleMesh = new THREE.Mesh(geos.buckleGeo, goldMat);
  buckleMesh.rotation.z = Math.PI / 2;
  buckleMesh.position.set(0, 0.475, 0.165);
  pantsWaistGroup.add(buckleMesh);
  scaleGroup.add(pantsWaistGroup);

  // 2. Upper Body Pivot (breathes gently)
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.44, 0);
  scaleGroup.add(bodyGroup);

  const torsoMesh = new THREE.Mesh(geos.torsoGeo, topMat);
  torsoMesh.position.set(0, 0.2, 0);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyGroup.add(torsoMesh);
  topMeshes.push(torsoMesh);

  // Delicate Indian Gold Necklace / Haar (for Woman saree & kurti)
  const necklaceGroup = new THREE.Group();
  const neckChain = new THREE.Mesh(geos.neckChainGeo, goldMat);
  neckChain.rotation.x = Math.PI / 2 + 0.48;
  neckChain.rotation.z = -0.15;
  neckChain.position.set(0, 0.352, 0.042);
  necklaceGroup.add(neckChain);
  const pendant = new THREE.Mesh(geos.pendantGeo, bindiMat);
  pendant.scale.set(1.0, 1.25, 0.55);
  pendant.position.set(0, 0.305, 0.142);
  necklaceGroup.add(pendant);
  bodyGroup.add(necklaceGroup);

  // --- Sculpted Dresses ---
  // A) Shirt-Pants (Man): crisp plain shirt + folded lapels + buttons + pocket
  const shirtDetailGroup = new THREE.Group();
  for (const side of [-1, 1]) {
    const collarWing = new THREE.Mesh(geos.collarWingGeo, plainTopMat);
    collarWing.rotation.set(0.35, 0, side * 0.65);
    collarWing.position.set(side * 0.055, 0.375, 0.115);
    shirtDetailGroup.add(collarWing);
    plainTopMeshes.push(collarWing);
  }
  const shirtCollarBack = new THREE.Mesh(geos.shirtCollarBackGeo, plainTopMat);
  shirtCollarBack.rotation.x = Math.PI / 2;
  shirtCollarBack.position.set(0, 0.39, -0.005);
  shirtDetailGroup.add(shirtCollarBack);
  plainTopMeshes.push(shirtCollarBack);
  for (let b = 0; b < 3; b++) {
    const btn = new THREE.Mesh(geos.buttonGeo, soleMat);
    btn.position.set(0, 0.31 - b * 0.075, 0.172);
    shirtDetailGroup.add(btn);
  }
  const pocket = new THREE.Mesh(geos.pocketGeo, blouseMat);
  pocket.scale.set(1.1, 1.0, 0.4);
  pocket.position.set(-0.075, 0.26, 0.155);
  shirtDetailGroup.add(pocket);
  blouseMeshes.push(pocket);
  bodyGroup.add(shirtDetailGroup);

  // B) Saree (Woman): silk butti skirt + 5 front pleats + kamarbandh waist chain + zari border + twin-border pallu
  const sareeGroup = new THREE.Group();
  const sareeBlouse = new THREE.Mesh(geos.sareeBlouseGeo, blouseMat);
  sareeBlouse.scale.set(0.96, 1.0, 0.91);
  sareeBlouse.position.set(0, 0.245, 0);
  sareeBlouse.castShadow = true;
  sareeGroup.add(sareeBlouse);
  blouseMeshes.push(sareeBlouse);

  const blouseNeck = new THREE.Mesh(geos.blouseNeckGeo, goldMat);
  blouseNeck.rotation.x = Math.PI / 2;
  blouseNeck.position.set(0, 0.365, 0.02);
  sareeGroup.add(blouseNeck);

  const midriffBand = new THREE.Mesh(geos.midriffBandGeo, skinMat);
  midriffBand.scale.set(0.96, 1.0, 0.88);
  midriffBand.position.set(0, 0.105, 0);
  sareeGroup.add(midriffBand);
  skinMeshes.push(midriffBand);

  const sareeLowerGroup = new THREE.Group();
  sareeLowerGroup.position.set(0, 0.06, 0);
  sareeGroup.add(sareeLowerGroup);

  const sareeSkirt = new THREE.Mesh(geos.sareeSkirtGeo, bottomMat);
  sareeSkirt.scale.set(1.04, 1, 0.92);
  sareeSkirt.position.set(0, -0.21, 0);
  sareeSkirt.castShadow = true;
  sareeSkirt.receiveShadow = true;
  sareeLowerGroup.add(sareeSkirt);
  bottomMeshes.push(sareeSkirt);

  // 5 layered Nivi saree pleats down the front
  for (const px of [-0.075, -0.038, 0, 0.038, 0.075]) {
    const pleat = new THREE.Mesh(geos.pleatGeo, bottomMat);
    pleat.position.set(px, -0.21, 0.198);
    pleat.rotation.x = -0.165;
    pleat.scale.set(0.78, 1, 0.55);
    sareeLowerGroup.add(pleat);
    bottomMeshes.push(pleat);
  }

  const sareeWaist = new THREE.Mesh(geos.sareeWaistGeo, bottomMat);
  sareeWaist.rotation.x = Math.PI / 2;
  sareeWaist.scale.set(1.04, 0.92, 1);
  sareeWaist.position.set(0, 0.068, 0);
  sareeGroup.add(sareeWaist);
  bottomMeshes.push(sareeWaist);

  // Gold Kamarbandh waist chain + side tuck clasp
  const kamarbandh = new THREE.Mesh(geos.kamarbandhGeo, goldMat);
  kamarbandh.rotation.x = Math.PI / 2;
  kamarbandh.scale.set(1.05, 0.94, 1);
  kamarbandh.position.set(0, 0.075, 0.005);
  sareeGroup.add(kamarbandh);

  // Ornate Banarasi Zari Bottom Border (double banded)
  const sareeBorder = new THREE.Mesh(geos.sareeBorderGeo, zariMat);
  sareeBorder.scale.set(1.04, 1, 0.92);
  sareeBorder.position.set(0, -0.415, 0);
  sareeLowerGroup.add(sareeBorder);

  // Rich Nivi Pallu with twin gold zari borders + back pleated drape
  const palluFront = new THREE.Mesh(geos.palluFrontGeo, topMat);
  palluFront.position.set(-0.01, 0.215, 0.145);
  palluFront.rotation.z = 0.6;
  palluFront.scale.set(1.15, 1.0, 0.44);
  sareeGroup.add(palluFront);
  topMeshes.push(palluFront);

  for (const offset of [-0.044, 0.044]) {
    const zariEdge = new THREE.Mesh(geos.zariEdgeGeo, zariMat);
    zariEdge.position.set(-0.01 + offset * 0.85, 0.215 - offset * 0.6, 0.155);
    zariEdge.rotation.z = 0.6;
    zariEdge.scale.set(0.85, 1.0, 0.45);
    sareeGroup.add(zariEdge);
  }

  const palluPin = new THREE.Mesh(geos.palluPinGeo, goldMat);
  palluPin.position.set(-0.14, 0.335, 0.105);
  sareeGroup.add(palluPin);

  const palluShoulder = new THREE.Mesh(geos.palluShoulderGeo, topMat);
  palluShoulder.scale.set(1.12, 0.85, 1.25);
  palluShoulder.position.set(-0.145, 0.355, 0);
  sareeGroup.add(palluShoulder);
  topMeshes.push(palluShoulder);

  const palluTail = new THREE.Mesh(geos.palluTailGeo, topMat);
  palluTail.position.set(-0.14, 0.11, -0.155);
  palluTail.rotation.z = 0.14;
  palluTail.scale.set(1.1, 1.0, 0.42);
  sareeGroup.add(palluTail);
  topMeshes.push(palluTail);

  const palluTailBorder = new THREE.Mesh(geos.palluTailBorderGeo, zariMat);
  palluTailBorder.position.set(-0.165, -0.09, -0.16);
  palluTailBorder.rotation.z = 0.14;
  sareeGroup.add(palluTailBorder);
  bodyGroup.add(sareeGroup);

  // C) Kurti (Woman): Anarkali flared silk-butti kurti + embroidered yoke + Bandhani dupatta with tassels
  const kurtiGroup = new THREE.Group();
  const kurtiLowerGroup = new THREE.Group();
  kurtiLowerGroup.position.set(0, 0.06, 0);
  kurtiGroup.add(kurtiLowerGroup);

  const kurtiSkirt = new THREE.Mesh(geos.kurtiSkirtGeo, topMat);
  kurtiSkirt.scale.set(1.02, 1, 0.9);
  kurtiSkirt.position.set(0, -0.135, 0);
  kurtiSkirt.castShadow = true;
  kurtiSkirt.receiveShadow = true;
  kurtiLowerGroup.add(kurtiSkirt);
  topMeshes.push(kurtiSkirt);

  // Vertical Anarkali Kali pleats
  for (const angle of [-0.55, -0.25, 0, 0.25, 0.55]) {
    const kali = new THREE.Mesh(geos.kaliGeo, goldMat);
    kali.position.set(Math.sin(angle) * 0.2, -0.14, Math.cos(angle) * 0.195);
    kali.rotation.x = -0.22;
    kali.rotation.z = -angle * 0.32;
    kali.scale.set(0.35, 1.0, 0.3);
    kurtiLowerGroup.add(kali);
  }

  // Ornate embroidered chest yoke + buttons
  const kurtiYoke = new THREE.Mesh(geos.kurtiYokeGeo, zariMat);
  kurtiYoke.scale.set(1.0, 1.0, 0.5);
  kurtiYoke.position.set(0, 0.28, 0.135);
  kurtiGroup.add(kurtiYoke);

  for (let b = 0; b < 3; b++) {
    const bead = new THREE.Mesh(geos.buttonGeo, goldMat);
    bead.position.set(0, 0.325 - b * 0.046, 0.184);
    kurtiGroup.add(bead);
  }

  const kurtiCollar = new THREE.Mesh(geos.kurtiCollarGeo, goldMat);
  kurtiCollar.rotation.x = Math.PI / 2;
  kurtiCollar.position.set(0, 0.378, 0.012);
  kurtiGroup.add(kurtiCollar);

  const kurtiHem = new THREE.Mesh(geos.kurtiHemGeo, zariMat);
  kurtiHem.scale.set(1.02, 1, 0.9);
  kurtiHem.position.set(0, -0.32, 0);
  kurtiLowerGroup.add(kurtiHem);

  // Bandhani Dupatta draped gracefully around neck & over shoulders with gold tassel ends
  const dupattaScarf = new THREE.Mesh(geos.dupattaScarfGeo, dupattaMat);
  dupattaScarf.rotation.x = Math.PI / 2 + 0.55;
  dupattaScarf.rotation.z = -0.15;
  dupattaScarf.position.set(0, 0.275, 0.025);
  kurtiGroup.add(dupattaScarf);
  dupattaMeshes.push(dupattaScarf);
  for (const side of [-1, 1]) {
    const end = new THREE.Mesh(geos.dupattaEndGeo, dupattaMat);
    end.position.set(side * 0.128, 0.11, -0.135);
    end.scale.set(1.0, 1.0, 0.46);
    kurtiGroup.add(end);
    dupattaMeshes.push(end);

    const tassel = new THREE.Mesh(geos.tasselGeo, goldMat);
    tassel.rotation.x = Math.PI;
    tassel.position.set(side * 0.128, -0.04, -0.135);
    kurtiGroup.add(tassel);
  }
  bodyGroup.add(kurtiGroup);

  // D) Kurta (Man): Silk-butti kurta + mandarin collar + embroidered sherwani placket + silk Angavastram stole
  const kurtaGroup = new THREE.Group();
  const kurtaLowerGroup = new THREE.Group();
  kurtaLowerGroup.position.set(0, 0.06, 0);
  kurtaGroup.add(kurtaLowerGroup);

  const kurtaSkirt = new THREE.Mesh(geos.kurtaSkirtGeo, topMat);
  kurtaSkirt.scale.set(1.06, 1, 0.88);
  kurtaSkirt.position.set(0, -0.115, 0);
  kurtaSkirt.castShadow = true;
  kurtaSkirt.receiveShadow = true;
  kurtaLowerGroup.add(kurtaSkirt);
  topMeshes.push(kurtaSkirt);

  const kurtaMandarin = new THREE.Mesh(geos.kurtaMandarinGeo, zariMat);
  kurtaMandarin.position.set(0, 0.396, 0);
  kurtaGroup.add(kurtaMandarin);

  const kurtaPlacket = new THREE.Mesh(geos.kurtaPlacketGeo, zariMat);
  kurtaPlacket.scale.set(1.0, 1.0, 0.45);
  kurtaPlacket.position.set(0, 0.255, 0.172);
  kurtaGroup.add(kurtaPlacket);

  for (let b = 0; b < 4; b++) {
    const btn = new THREE.Mesh(geos.buttonGeo, goldMat);
    btn.position.set(0, 0.328 - b * 0.05, 0.186);
    kurtaGroup.add(btn);
  }

  const kurtaHem = new THREE.Mesh(geos.kurtaHemGeo, zariMat);
  kurtaHem.scale.set(1.06, 1, 0.88);
  kurtaHem.position.set(0, -0.275, 0);
  kurtaLowerGroup.add(kurtaHem);

  // Traditional Cream & Gold Angavastram Silk Stole over left shoulder
  const stoleFront = new THREE.Mesh(geos.stoleFrontGeo, dupattaMat);
  stoleFront.scale.set(1.1, 1.0, 0.38);
  stoleFront.position.set(-0.115, 0.16, 0.148);
  stoleFront.rotation.z = 0.08;
  kurtaGroup.add(stoleFront);
  dupattaMeshes.push(stoleFront);

  const stoleShoulder = new THREE.Mesh(geos.stoleShoulderGeo, dupattaMat);
  stoleShoulder.scale.set(1.1, 0.72, 1.35);
  stoleShoulder.position.set(-0.125, 0.365, 0);
  kurtaGroup.add(stoleShoulder);
  dupattaMeshes.push(stoleShoulder);

  const stoleBack = new THREE.Mesh(geos.stoleFrontGeo, dupattaMat);
  stoleBack.scale.set(1.1, 1.0, 0.38);
  stoleBack.position.set(-0.115, 0.16, -0.148);
  kurtaGroup.add(stoleBack);
  dupattaMeshes.push(stoleBack);

  for (const sz of [0.155, -0.155]) {
    const stoleZari = new THREE.Mesh(geos.stoleZariGeo, zariMat);
    stoleZari.position.set(-0.105, -0.005, sz);
    kurtaGroup.add(stoleZari);
  }
  bodyGroup.add(kurtaGroup);

  // Soft tailored arms (shoulder + sleeve + zari cuff + forearm + bangles/watch + hand)
  const armParts: {
    pivot: THREE.Group;
    shoulder: THREE.Mesh;
    shortSleeve: THREE.Mesh;
    longSleeve: THREE.Mesh;
    cuff: THREE.Mesh;
    forearm: THREE.Mesh;
    bangles: THREE.Mesh[];
  }[] = [];

  const makeArm = (side: 1 | -1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.22, 0.32, 0);

    const shoulder = new THREE.Mesh(geos.shoulderGeo, topMat);
    shoulder.castShadow = true;
    pivot.add(shoulder);

    const shortSleeve = new THREE.Mesh(geos.shortSleeveGeo, topMat);
    shortSleeve.position.set(0, -0.055, 0);
    shortSleeve.castShadow = true;
    pivot.add(shortSleeve);

    const longSleeve = new THREE.Mesh(geos.longSleeveGeo, topMat);
    longSleeve.position.set(0, -0.095, 0);
    longSleeve.castShadow = true;
    pivot.add(longSleeve);

    const cuff = new THREE.Mesh(geos.cuffGeo, zariMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.158, 0);
    pivot.add(cuff);

    const forearm = new THREE.Mesh(geos.forearmGeo, skinMat);
    forearm.position.set(0, -0.145, 0);
    forearm.castShadow = true;
    pivot.add(forearm);
    skinMeshes.push(forearm);

    const bangles: THREE.Mesh[] = [];
    for (const by of [-0.165, -0.185]) {
      const bangle = new THREE.Mesh(geos.bangleGeo, goldMat);
      bangle.rotation.x = Math.PI / 2;
      bangle.position.set(0, by, 0);
      pivot.add(bangle);
      bangles.push(bangle);
    }

    const hand = new THREE.Mesh(geos.handGeo, skinMat);
    hand.position.set(0, -0.225, 0);
    hand.castShadow = true;
    pivot.add(hand);
    skinMeshes.push(hand);

    bodyGroup.add(pivot);
    armParts.push({ pivot, shoulder, shortSleeve, longSleeve, cuff, forearm, bangles });
    return pivot;
  };
  const leftArmPivot = makeArm(1);
  const rightArmPivot = makeArm(-1);

  // Neck
  const neck = new THREE.Mesh(geos.neckGeo, skinMat);
  neck.position.set(0, 0.415, 0);
  neck.castShadow = true;
  bodyGroup.add(neck);
  skinMeshes.push(neck);

  // 3. Expressive Rounded Head (Round / Oval / Square) + Jhumkas & Bindi
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.675, 0);
  bodyGroup.add(headGroup);

  const headMesh = new THREE.Mesh(geos.headGeo, skinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);
  skinMeshes.push(headMesh);

  const roundCheekGroup = new THREE.Group();
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(geos.cheekGeo, skinMat);
    cheek.scale.set(1.05, 0.88, 0.92);
    cheek.position.set(side * 0.145, -0.065, 0.115);
    roundCheekGroup.add(cheek);
    skinMeshes.push(cheek);
  }
  headGroup.add(roundCheekGroup);

  const ovalChin = new THREE.Mesh(geos.ovalChinGeo, skinMat);
  ovalChin.scale.set(0.92, 0.86, 0.92);
  ovalChin.position.set(0, -0.15, 0.055);
  ovalChin.castShadow = true;
  headGroup.add(ovalChin);
  skinMeshes.push(ovalChin);

  const squareJawGroup = new THREE.Group();
  const jawBar = new THREE.Mesh(geos.jawBarGeo, skinMat);
  jawBar.rotation.z = Math.PI / 2;
  jawBar.scale.set(1.0, 1.0, 1.18);
  jawBar.position.set(0, -0.145, 0.065);
  jawBar.castShadow = true;
  squareJawGroup.add(jawBar);
  skinMeshes.push(jawBar);
  for (const side of [-1, 1]) {
    const jawCorner = new THREE.Mesh(geos.jawCornerGeo, skinMat);
    jawCorner.position.set(side * 0.145, -0.11, 0.05);
    jawCorner.castShadow = true;
    squareJawGroup.add(jawCorner);
    skinMeshes.push(jawCorner);
  }
  headGroup.add(squareJawGroup);

  const ears: THREE.Mesh[] = [];
  const jhumkas: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(geos.earGeo, skinMat);
    ear.scale.set(0.65, 1.0, 0.8);
    ear.position.set(side * 0.295, -0.015, -0.01);
    headGroup.add(ear);
    ears.push(ear);
    skinMeshes.push(ear);

    const jhumka = new THREE.Group();
    jhumka.position.set(side * 0.298, -0.072, 0);
    const bell = new THREE.Mesh(geos.jhumkaBellGeo, goldMat);
    jhumka.add(bell);
    const pearl = new THREE.Mesh(geos.jhumkaPearlGeo, jasmineMat);
    pearl.position.set(0, -0.025, 0);
    jhumka.add(pearl);
    headGroup.add(jhumka);
    jhumkas.push(jhumka);
  }

  // Facial features
  const faceGroup = new THREE.Group();
  headGroup.add(faceGroup);

  const nose = new THREE.Mesh(geos.noseGeo, skinMat);
  nose.position.set(0, -0.03, 0.282);
  faceGroup.add(nose);
  skinMeshes.push(nose);

  const bindiMesh = new THREE.Mesh(geos.bindiGeo, bindiMat);
  bindiMesh.scale.set(1, 1, 0.42);
  bindiMesh.position.set(0, 0.095, 0.28);
  faceGroup.add(bindiMesh);

  const blushMeshes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const blush = new THREE.Mesh(geos.blushGeo, blushMat);
    blush.scale.set(1.15, 0.56, 0.35);
    blush.position.set(side * 0.142, -0.06, 0.244);
    faceGroup.add(blush);
    blushMeshes.push(blush);
  }

  const smile = new THREE.Mesh(geos.smileGeo, eyeDarkMat);
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.08, 0.264);
  faceGroup.add(smile);

  const makeEye = (x: number) => {
    const eg = new THREE.Group();
    eg.position.set(x, 0.02, 0.25);
    const sclera = new THREE.Mesh(geos.scleraGeo, eyeWhiteMat);
    sclera.scale.set(0.95, 1.05, 0.36);
    eg.add(sclera);
    const pupil = new THREE.Mesh(geos.pupilGeo, eyeDarkMat);
    pupil.scale.set(0.86, 1.02, 0.38);
    pupil.position.set(0, -0.003, 0.012);
    eg.add(pupil);
    const glint = new THREE.Mesh(geos.glintGeo, eyeShineMat);
    glint.position.set(0.014, 0.02, 0.028);
    eg.add(glint);
    faceGroup.add(eg);
  };
  makeEye(0.102);
  makeEye(-0.102);

  const makeEyelid = (x: number): THREE.Group => {
    const lid = new THREE.Group();
    lid.position.set(x, 0.072, 0.26);
    const flap = new THREE.Mesh(geos.lidGeo, skinMat);
    flap.scale.set(1.0, 0.95, 0.42);
    flap.position.set(0, -0.05, 0);
    lid.add(flap);
    skinMeshes.push(flap);
    const lash = new THREE.Mesh(geos.lashGeo, eyeDarkMat);
    lash.rotation.z = Math.PI / 2;
    lash.position.set(0, -0.095, 0.012);
    lid.add(lash);
    lid.scale.y = 0.05;
    faceGroup.add(lid);
    return lid;
  };
  const leftEyelid = makeEyelid(0.102);
  const rightEyelid = makeEyelid(-0.102);

  const brows: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(geos.browGeo, hairMat);
    brow.rotation.z = Math.PI / 2 + side * 0.1;
    brow.position.set(side * 0.102, 0.105, 0.262);
    faceGroup.add(brow);
    brows.push(brow);
    hairMeshes.push(brow);
  }

  // 4. Sculpted Hair Styles + Jasmine Gajra garland around Woman's bun
  const addPuff = (
    parent: THREE.Group,
    r: number,
    x: number,
    y: number,
    z: number,
    sx = 1,
    sy = 1,
    sz = 1,
    mat: THREE.Material = hairMat,
  ) => {
    const m = new THREE.Mesh(geos.getPuffGeo(r), mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    if (mat === hairMat) {
      hairMeshes.push(m);
    }
    return m;
  };

  const hairShort = new THREE.Group();
  addPuff(hairShort, 0.305, 0, 0.085, -0.025, 1.07, 0.84, 1.03);
  addPuff(hairShort, 0.165, 0.11, 0.17, 0.12, 1.25, 0.56, 0.86);
  addPuff(hairShort, 0.145, -0.14, 0.16, 0.12, 1.12, 0.5, 0.8);
  addPuff(hairShort, 0.21, 0, 0.02, -0.18, 1.2, 0.72, 0.7);
  headGroup.add(hairShort);

  const hairLong = new THREE.Group();
  addPuff(hairLong, 0.308, 0, 0.09, -0.02, 1.08, 0.84, 1.03);
  addPuff(hairLong, 0.15, 0.13, 0.165, 0.12, 1.2, 0.52, 0.82);
  addPuff(hairLong, 0.15, -0.13, 0.165, 0.12, 1.2, 0.52, 0.82);
  const longBack = new THREE.Mesh(geos.longBackGeo, hairMat);
  longBack.scale.set(1.18, 1.0, 0.56);
  longBack.position.set(0, -0.17, -0.185);
  longBack.castShadow = true;
  hairLong.add(longBack);
  hairMeshes.push(longBack);
  for (const side of [-1, 1]) {
    const lock = new THREE.Mesh(geos.sideLockGeo, hairMat);
    lock.position.set(side * 0.255, -0.11, 0.02);
    lock.castShadow = true;
    hairLong.add(lock);
    hairMeshes.push(lock);
  }
  headGroup.add(hairLong);

  const hairBun = new THREE.Group();
  addPuff(hairBun, 0.305, 0, 0.088, -0.02, 1.07, 0.84, 1.02);
  addPuff(hairBun, 0.14, 0.12, 0.17, 0.12, 1.18, 0.48, 0.78);
  addPuff(hairBun, 0.14, -0.12, 0.17, 0.12, 1.18, 0.48, 0.78);
  addPuff(hairBun, 0.135, 0, 0.22, -0.26, 1.06, 0.98, 1.0);
  const band = new THREE.Mesh(geos.hairBandGeo, goldMat);
  band.position.set(0, 0.205, -0.21);
  band.rotation.x = Math.PI / 2 - 0.5;
  hairBun.add(band);

  // Jasmine Gajra flower garland circling the bun for Woman
  const gajraGroup = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(geos.petalGeo, jasmineMat);
    petal.position.set(
      Math.cos(a) * 0.115,
      0.215 + Math.sin(a) * 0.072,
      -0.23 - Math.sin(a) * 0.052,
    );
    gajraGroup.add(petal);
  }
  hairBun.add(gajraGroup);
  headGroup.add(hairBun);

  const hairGroups: Record<HairStyle, THREE.Group> = {
    short: hairShort,
    long: hairLong,
    bun: hairBun,
  };

  const applyFaceShape = (faceShape: FaceShape) => {
    if (faceShape === 'round') {
      headMesh.scale.set(1.1, 0.94, 1.01);
      roundCheekGroup.visible = true;
      ovalChin.visible = false;
      squareJawGroup.visible = false;
      ears[0].position.x = -0.312;
      ears[1].position.x = 0.312;
      jhumkas[0].position.x = -0.315;
      jhumkas[1].position.x = 0.315;
      faceGroup.position.z = 0.004;
    } else if (faceShape === 'oval') {
      headMesh.scale.set(0.95, 1.04, 0.96);
      roundCheekGroup.visible = false;
      ovalChin.visible = true;
      squareJawGroup.visible = false;
      ears[0].position.x = -0.275;
      ears[1].position.x = 0.275;
      jhumkas[0].position.x = -0.278;
      jhumkas[1].position.x = 0.278;
      faceGroup.position.z = -0.006;
    } else {
      headMesh.scale.set(1.03, 0.95, 0.97);
      roundCheekGroup.visible = false;
      ovalChin.visible = false;
      squareJawGroup.visible = true;
      ears[0].position.x = -0.295;
      ears[1].position.x = 0.295;
      jhumkas[0].position.x = -0.298;
      jhumkas[1].position.x = 0.298;
      faceGroup.position.z = -0.004;
    }
  };

  const baseColor = new THREE.Color();
  const darkerColor = new THREE.Color();
  const softLightColor = new THREE.Color();
  let isSareeOutfit = initialTraits.outfitStyle === 'saree';

  const applyTraits = (traits: HumanAppearanceTraits) => {
    baseColor.set(traits.dressColor);
    darkerColor.copy(baseColor).offsetHSL(0, 0.05, -0.15);
    softLightColor.copy(baseColor).offsetHSL(0, -0.14, 0.28);

    const nextSkinMat = shared.getPaletteToonMat('skin', traits.skinTone);
    if (nextSkinMat !== skinMat) {
      skinMat = nextSkinMat;
      for (const m of skinMeshes) m.material = skinMat;
    }

    const nextHairMat = shared.getPaletteToonMat('hair', traits.hairColor);
    if (nextHairMat !== hairMat) {
      hairMat = nextHairMat;
      for (const m of hairMeshes) m.material = hairMat;
    }

    const nextTopMat = shared.getPaletteToonMat('topSilk', baseColor, textures.silkButti);
    if (nextTopMat !== topMat) {
      topMat = nextTopMat;
      for (const m of topMeshes) m.material = topMat;
    }

    const nextPlainTopMat = shared.getPaletteToonMat('topPlain', baseColor);
    if (nextPlainTopMat !== plainTopMat) {
      plainTopMat = nextPlainTopMat;
      for (const m of plainTopMeshes) m.material = plainTopMat;
    }

    const nextBlouseMat = shared.getPaletteToonMat('blouse', darkerColor);
    if (nextBlouseMat !== blouseMat) {
      blouseMat = nextBlouseMat;
      for (const m of blouseMeshes) m.material = blouseMat;
    }

    const dupattaColor = traits.outfitStyle === 'kurta' ? '#F8F0DC' : softLightColor;
    const nextDupattaMat = shared.getPaletteToonMat('dupatta', dupattaColor, textures.bandhani);
    if (nextDupattaMat !== dupattaMat) {
      dupattaMat = nextDupattaMat;
      for (const m of dupattaMeshes) m.material = dupattaMat;
    }

    const nextBottomMat = shared.getPaletteToonMat('bottomSilk', baseColor, textures.silkButti);
    if (nextBottomMat !== bottomMat) {
      bottomMat = nextBottomMat;
      for (const m of bottomMeshes) m.material = bottomMat;
    }

    const pantColor = traits.outfitStyle === 'shirt-pants' ? '#2A3240' : '#F4EAD2';
    const nextPantPlainMat = shared.getPaletteToonMat('pantPlain', pantColor);
    if (nextPantPlainMat !== pantPlainMat) {
      pantPlainMat = nextPantPlainMat;
      for (const m of pantPlainMeshes) m.material = pantPlainMat;
    }

    // Height
    const hScale = HEIGHT_SCALES[traits.height];
    scaleGroup.scale.setScalar(hScale);
    shadowMesh.scale.setScalar(hScale);
    selectionRing.scale.setScalar(hScale);

    // Gender & Outfit proportions
    const isMan = traits.gender === 'man';
    const isSaree = traits.outfitStyle === 'saree';
    const isKurti = traits.outfitStyle === 'kurti';
    const isKurta = traits.outfitStyle === 'kurta';
    const isShirtPants = traits.outfitStyle === 'shirt-pants';

    torsoMesh.scale.set(isMan ? 1.06 : 0.94, 1.0, 0.9);
    const armOffsetX = isMan ? 0.232 : 0.206;

    for (let i = 0; i < armParts.length; i++) {
      const side = i === 0 ? 1 : -1;
      const ap = armParts[i];
      ap.pivot.position.set(side * armOffsetX, 0.32, 0);
      ap.pivot.scale.setScalar(isMan ? 1.03 : 0.94);

      const useBlouseSleeve = isSaree;
      ap.shoulder.material = useBlouseSleeve ? blouseMat : isShirtPants ? plainTopMat : topMat;
      ap.shortSleeve.material = useBlouseSleeve ? blouseMat : isShirtPants ? plainTopMat : topMat;
      ap.longSleeve.material = topMat;

      const shortArm = isSaree || isShirtPants;
      ap.shortSleeve.visible = shortArm;
      ap.forearm.visible = shortArm;
      ap.longSleeve.visible = !shortArm;
      ap.cuff.visible = isKurti || isKurta;
      for (const b of ap.bangles) {
        b.visible = !isMan && (isSaree || isKurti);
      }
    }

    for (const blush of blushMeshes) {
      blush.visible = !isMan;
    }
    bindiMesh.visible = !isMan;
    necklaceGroup.visible = !isMan && (isSaree || isKurti);
    gajraGroup.visible = !isMan;
    for (const jhumka of jhumkas) {
      jhumka.visible = !isMan;
    }

    for (let i = 0; i < brows.length; i++) {
      const side = i === 0 ? -1 : 1;
      brows[i].scale.set(isMan ? 1.18 : 0.85, isMan ? 1.08 : 0.92, 1);
      brows[i].rotation.z = Math.PI / 2 + side * (isMan ? 0.04 : 0.14);
    }

    applyFaceShape(traits.faceShape);

    hairGroups.short.visible = traits.hairStyle === 'short';
    hairGroups.long.visible = traits.hairStyle === 'long';
    hairGroups.bun.visible = traits.hairStyle === 'bun';

    torsoMesh.visible = !isSaree;
    sareeGroup.visible = isSaree;
    kurtiGroup.visible = isKurti;
    kurtaGroup.visible = isKurta;
    shirtDetailGroup.visible = isShirtPants;
    pantsWaistGroup.visible = isShirtPants;

    isSareeOutfit = isSaree;
    for (const grp of legSneakerGroups) {
      grp.visible = isShirtPants;
    }
    for (const grp of legTraditionalGroups) {
      grp.visible = !isShirtPants;
    }
    for (const leg of legMeshes) {
      leg.visible = !isSaree;
    }
    for (const ankle of ankleMeshes) {
      ankle.visible = !isShirtPants;
    }
    for (const payal of payalMeshes) {
      payal.visible = !isMan && (isSaree || isKurti);
    }
  };
  applyTraits(initialTraits);

  // Idle breathing, walking leg/arm stride, periodic blinking & cheerful tap-to-wave animation
  let blinkTimer = 2.4;
  let blinkElapsed = -1;
  let waveTimer = 0;
  let walkBlend = 0;
  let walkPhase = 0;
  const BLINK_DURATION = 0.16;
  const WAVE_DURATION = 1.45;

  const triggerWave = () => {
    waveTimer = WAVE_DURATION;
  };

  const applySkirtPose = (pose: CharacterPose) => {
    if (pose === 'sit_chair' || pose === 'work_laptop') {
      sareeLowerGroup.rotation.x = -0.92;
      sareeLowerGroup.scale.set(1.04, 0.78, 0.96);
      sareeLowerGroup.position.set(0, 0.04, 0.04);
      kurtiLowerGroup.rotation.x = -0.82;
      kurtiLowerGroup.scale.set(1.04, 0.76, 0.96);
      kurtiLowerGroup.position.set(0, 0.04, 0.04);
      kurtaLowerGroup.rotation.x = -0.78;
      kurtaLowerGroup.scale.set(1.02, 0.78, 0.96);
      kurtaLowerGroup.position.set(0, 0.04, 0.03);
    } else if (pose === 'sit_floor') {
      sareeLowerGroup.rotation.x = -1.16;
      sareeLowerGroup.scale.set(1.1, 0.68, 0.98);
      sareeLowerGroup.position.set(0, 0.02, 0.05);
      kurtiLowerGroup.rotation.x = -1.06;
      kurtiLowerGroup.scale.set(1.08, 0.68, 0.98);
      kurtiLowerGroup.position.set(0, 0.02, 0.05);
      kurtaLowerGroup.rotation.x = -1.02;
      kurtaLowerGroup.scale.set(1.06, 0.72, 0.96);
      kurtaLowerGroup.position.set(0, 0.02, 0.04);
    } else {
      sareeLowerGroup.rotation.set(0, 0, 0);
      sareeLowerGroup.scale.set(1, 1, 1);
      sareeLowerGroup.position.set(0, 0.06, 0);
      kurtiLowerGroup.rotation.set(0, 0, 0);
      kurtiLowerGroup.scale.set(1, 1, 1);
      kurtiLowerGroup.position.set(0, 0.06, 0);
      kurtaLowerGroup.rotation.set(0, 0, 0);
      kurtaLowerGroup.scale.set(1, 1, 1);
      kurtaLowerGroup.position.set(0, 0.06, 0);
    }
  };

  const getHeadAnchorLocalY = () => {
    const hScale = scaleGroup.scale.y || 1;
    return scaleGroup.position.y + 1.56 * hScale;
  };

  const update = (
    elapsedSec: number,
    dt: number,
    reducedMotion: boolean,
    isWalking = false,
    pose: CharacterPose = 'stand',
  ) => {
    const activePose: CharacterPose = isWalking ? 'stand' : pose;
    const isChairSit = activePose === 'sit_chair' || activePose === 'work_laptop';
    const isFloorSit = activePose === 'sit_floor';
    const isSeated = isChairSit || isFloorSit;

    applySkirtPose(activePose);

    const baseOffsetY = isChairSit ? 0.06 : isFloorSit ? -0.22 : 0;
    shadowMesh.visible = !isChairSit;
    hitBox.position.y = isFloorSit ? 0.64 : isChairSit ? 0.92 : 0.86;

    if (reducedMotion) {
      walkBlend = 0;
      scaleGroup.position.y = baseOffsetY;
      bodyGroup.position.y = 0.44;
      bodyGroup.rotation.set(activePose === 'work_laptop' ? 0.08 : 0, 0, 0);
      bodyGroup.scale.set(1, 1, 1);
      if (isChairSit) {
        leftLegPivot.rotation.set(-1.14, 0, 0);
        rightLegPivot.rotation.set(-1.14, 0, 0);
      } else if (isFloorSit) {
        leftLegPivot.rotation.set(-1.38, 0, 0.22);
        rightLegPivot.rotation.set(-1.38, 0, -0.22);
      } else {
        leftLegPivot.rotation.set(0, 0, 0);
        rightLegPivot.rotation.set(0, 0, 0);
      }
      if (activePose === 'work_laptop') {
        leftArmPivot.rotation.set(-1.24, 0, -0.14);
        rightArmPivot.rotation.set(-1.24, 0, 0.14);
      } else if (isChairSit) {
        leftArmPivot.rotation.set(-0.38, 0, 0.14);
        rightArmPivot.rotation.set(-0.38, 0, -0.14);
      } else if (isFloorSit) {
        leftArmPivot.rotation.set(-0.46, 0, 0.16);
        rightArmPivot.rotation.set(-0.46, 0, -0.16);
      } else {
        leftArmPivot.rotation.set(0, 0, 0.1);
        rightArmPivot.rotation.set(0, 0, -0.1);
      }
      headGroup.rotation.set(activePose === 'work_laptop' ? 0.12 : 0, 0, 0);
      leftEyelid.scale.y = 0.05;
      rightEyelid.scale.y = 0.05;
      return;
    }

    walkBlend = isSeated
      ? 0
      : THREE.MathUtils.damp(walkBlend, isWalking ? 1 : 0, isWalking ? 14 : 12, dt);
    if (!isSeated && isWalking) {
      walkPhase += dt * 9.5;
    } else if (!isSeated && walkBlend > 0.02) {
      walkPhase += dt * 6;
    } else {
      walkPhase = 0;
    }

    const stride = Math.sin(walkPhase);
    const legSwingAmp = (isSareeOutfit ? 0.24 : 0.62) * walkBlend;
    const armSwingAmp = 0.52 * walkBlend;
    const strideBounce = Math.abs(stride) * 0.055 * walkBlend;

    if (isChairSit) {
      leftLegPivot.rotation.set(-1.14, 0, 0);
      rightLegPivot.rotation.set(-1.14, 0, 0);
    } else if (isFloorSit) {
      leftLegPivot.rotation.set(-1.38, 0, 0.22);
      rightLegPivot.rotation.set(-1.38, 0, -0.22);
    } else {
      leftLegPivot.rotation.set(-stride * legSwingAmp, 0, 0);
      rightLegPivot.rotation.set(stride * legSwingAmp, 0, 0);
    }

    const breath = Math.sin(elapsedSec * 2.1);
    bodyGroup.position.y = 0.44 + breath * 0.012;
    bodyGroup.rotation.z = stride * 0.035 * walkBlend;
    bodyGroup.rotation.x =
      activePose === 'work_laptop'
        ? 0.09 + Math.sin(elapsedSec * 2.6) * 0.015
        : isSeated
          ? 0.03 + breath * 0.01
          : 0.04 * walkBlend;
    bodyGroup.scale.set(1 + breath * 0.012, 1 + breath * 0.015, 1 + breath * 0.012);

    if (activePose === 'work_laptop') {
      const typeLeft = Math.sin(elapsedSec * 12.5) * 0.09;
      const typeRight = Math.sin(elapsedSec * 12.5 + 2.4) * 0.09;
      leftArmPivot.rotation.set(-1.24 + typeLeft, 0, -0.14);
      headGroup.rotation.x = 0.12 + Math.sin(elapsedSec * 1.9) * 0.03;
      headGroup.rotation.y = Math.sin(elapsedSec * 1.3) * 0.08;

      if (waveTimer > 0) {
        waveTimer = Math.max(0, waveTimer - dt);
        const prog = 1 - waveTimer / WAVE_DURATION;
        const env = Math.sin(prog * Math.PI);
        scaleGroup.position.y = baseOffsetY;
        rightArmPivot.rotation.z = -0.12 - env * 2.45 + Math.sin(elapsedSec * 16) * 0.25 * env;
        rightArmPivot.rotation.x = -0.18 * env;
      } else {
        scaleGroup.position.y = baseOffsetY;
        rightArmPivot.rotation.set(-1.24 + typeRight, 0, 0.14);
      }
    } else if (isSeated) {
      leftArmPivot.rotation.set(-0.38 - breath * 0.03, 0, 0.14);
      headGroup.rotation.x = 0;
      headGroup.rotation.y = Math.sin(elapsedSec * 0.72) * 0.11;

      if (waveTimer > 0) {
        waveTimer = Math.max(0, waveTimer - dt);
        const prog = 1 - waveTimer / WAVE_DURATION;
        const env = Math.sin(prog * Math.PI);
        scaleGroup.position.y = baseOffsetY;
        rightArmPivot.rotation.z = -0.14 - env * 2.35 + Math.sin(elapsedSec * 16) * 0.25 * env;
        rightArmPivot.rotation.x = -0.22 * env;
      } else {
        scaleGroup.position.y = baseOffsetY;
        rightArmPivot.rotation.set(-0.38 - breath * 0.03, 0, -0.14);
      }
    } else {
      leftArmPivot.rotation.set(stride * armSwingAmp, 0, 0.12 + breath * 0.03);
      headGroup.rotation.x = 0;
      headGroup.rotation.y = Math.sin(elapsedSec * 0.65) * 0.09 * (1 - walkBlend * 0.65);

      if (waveTimer > 0) {
        waveTimer = Math.max(0, waveTimer - dt);
        const prog = 1 - waveTimer / WAVE_DURATION;
        const env = Math.sin(prog * Math.PI);
        const hop = Math.max(0, Math.sin(prog * Math.PI * 2)) * 0.09 * env;
        scaleGroup.position.y = Math.max(hop, strideBounce);
        rightArmPivot.rotation.z = -0.12 - env * 2.45 + Math.sin(elapsedSec * 16) * 0.25 * env;
        rightArmPivot.rotation.x = -0.18 * env;
      } else {
        scaleGroup.position.y = strideBounce;
        rightArmPivot.rotation.set(-stride * armSwingAmp, 0, -0.12 - breath * 0.03);
      }
    }

    if (blinkElapsed >= 0) {
      blinkElapsed += dt;
      const t = blinkElapsed / BLINK_DURATION;
      if (t >= 1) {
        blinkElapsed = -1;
        leftEyelid.scale.y = 0.05;
        rightEyelid.scale.y = 0.05;
      } else {
        const lidScale = 0.05 + Math.sin(t * Math.PI) * 0.96;
        leftEyelid.scale.y = lidScale;
        rightEyelid.scale.y = lidScale;
      }
    } else {
      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        blinkElapsed = 0;
        blinkTimer = 2.6 + ((Math.sin(elapsedSec * 12.7) + 1) * 0.5) * 2.8;
      }
    }
  };

  const setSelected = (selected: boolean) => {
    selectionRing.visible = selected;
  };

  return {
    rootGroup,
    hitBox,
    applyTraits,
    setSelected,
    triggerWave,
    getHeadAnchorLocalY,
    update,
  };
}
