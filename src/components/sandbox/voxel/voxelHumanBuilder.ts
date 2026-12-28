import * as THREE from 'three';
import {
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
  update: (elapsedSec: number, dt: number, reducedMotion: boolean, isWalking?: boolean) => void;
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

/**
 * Smooth rounded chibi character builder (MeshToonMaterial) with detailed
 * Indian outfits (Kanjeevaram-style saree with pleats & zari pallu, embroidered
 * kurti with dupatta & jhumkas, kurta with mandarin collar & stole, plus
 * smart casual shirt-pants).
 */
export function buildVoxelHuman(
  tracker: VoxelResourceTracker,
  initialTraits: HumanAppearanceTraits,
): VoxelHumanRefs {
  const rootGroup = new THREE.Group();
  const scaleGroup = new THREE.Group();
  rootGroup.add(scaleGroup);

  const gradientMap = createToonGradientMap(tracker);
  const textures = createIndianTextures(tracker);
  const track = <T extends THREE.BufferGeometry>(geo: T): T =>
    tracker.trackGeometry(geo);

  const skinMat = makeToonMat(tracker, initialTraits.skinTone, gradientMap);
  const hairMat = makeToonMat(tracker, initialTraits.hairColor, gradientMap);
  const topMat = makeToonMat(tracker, initialTraits.dressColor, gradientMap, textures.silkButti);
  const plainTopMat = makeToonMat(tracker, initialTraits.dressColor, gradientMap);
  const blouseMat = makeToonMat(tracker, initialTraits.dressColor, gradientMap);
  const bottomMat = makeToonMat(tracker, '#2C3442', gradientMap, textures.silkButti);
  const pantPlainMat = makeToonMat(tracker, '#2C3442', gradientMap);
  const zariMat = makeToonMat(tracker, '#FFFFFF', gradientMap, textures.zariBorder);
  const goldMat = makeToonMat(tracker, '#E8AF30', gradientMap);
  const dupattaMat = makeToonMat(tracker, '#F3E5C8', gradientMap, textures.bandhani);
  const beltMat = makeToonMat(tracker, '#36271E', gradientMap);

  const shoeMat = makeToonMat(tracker, '#2D2724', gradientMap);
  const soleMat = makeToonMat(tracker, '#F3EEE3', gradientMap);
  const sandalMat = makeToonMat(tracker, '#7A4C2E', gradientMap);
  const eyeWhiteMat = makeToonMat(tracker, '#FAF7F0', gradientMap);
  const eyeDarkMat = makeToonMat(tracker, '#1E1B18', gradientMap);
  const eyeShineMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
  tracker.materials.push(eyeShineMat);
  const blushMat = makeToonMat(tracker, '#E88D84', gradientMap);
  const bindiMat = new THREE.MeshBasicMaterial({ color: '#B92B27' });
  tracker.materials.push(bindiMat);
  const jasmineMat = makeToonMat(tracker, '#FFFDF5', gradientMap);

  // Ground contact shadow
  const shadowMesh = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.36, 24)),
    (() => {
      const m = new THREE.MeshBasicMaterial({
        color: '#1D1B18',
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      });
      tracker.materials.push(m);
      return m;
    })(),
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.009;
  rootGroup.add(shadowMesh);

  // Crisp pixel selection ring (matches pet selection ring exactly)
  const selectionRing = new THREE.Group();
  const selBarMat = new THREE.MeshBasicMaterial({
    color: '#F4B41B',
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  tracker.materials.push(selBarMat);
  const selEdgeGeo = track(new THREE.PlaneGeometry(0.92, 0.075));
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

  // Tap hitbox for wave reaction
  const hitBox = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.92, 1.72, 0.78)),
    (() => {
      const m = new THREE.MeshBasicMaterial({ visible: false });
      tracker.materials.push(m);
      return m;
    })(),
  );
  hitBox.position.set(0, 0.86, 0);
  hitBox.userData.isHumanAvatar = true;
  rootGroup.add(hitBox);

  // 1. Footwear & Legs (Hip-pivoted for walking animation; Sneakers vs Curled-Toe Mojari + Payal Anklets)
  const HIP_Y = 0.38;
  const soleGeo = track(new THREE.CylinderGeometry(0.072, 0.076, 0.026, 16));
  const shoeGeo = track(new THREE.CapsuleGeometry(0.066, 0.072, 8, 14));
  const toeCapGeo = track(new THREE.SphereGeometry(0.058, 12, 10));
  const mojariTipGeo = track(new THREE.ConeGeometry(0.032, 0.065, 10));
  const legGeo = track(new THREE.CapsuleGeometry(0.066, 0.2, 8, 16));
  const ankleGeo = track(new THREE.CylinderGeometry(0.048, 0.048, 0.055, 14));
  const payalGeo = track(new THREE.TorusGeometry(0.052, 0.009, 8, 16));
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
    const sole = new THREE.Mesh(soleGeo, soleMat);
    sole.scale.set(1, 1, 1.32);
    sole.position.set(0, 0.013 - HIP_Y, 0.024);
    sole.castShadow = true;
    legSneakerGroup.add(sole);

    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, 0.062 - HIP_Y, 0.022);
    shoe.castShadow = true;
    legSneakerGroup.add(shoe);

    const cap = new THREE.Mesh(toeCapGeo, soleMat);
    cap.scale.set(1.02, 0.65, 0.85);
    cap.position.set(0, 0.052 - HIP_Y, 0.088);
    legSneakerGroup.add(cap);

    // Traditional Indian Mojari / Jutti with curled toe
    const mojariSole = new THREE.Mesh(soleGeo, sandalMat);
    mojariSole.scale.set(0.95, 0.85, 1.28);
    mojariSole.position.set(0, 0.012 - HIP_Y, 0.024);
    mojariSole.castShadow = true;
    legTraditionalGroup.add(mojariSole);

    const mojariUpper = new THREE.Mesh(shoeGeo, zariMat);
    mojariUpper.rotation.x = Math.PI / 2;
    mojariUpper.scale.set(0.94, 0.72, 0.94);
    mojariUpper.position.set(0, 0.045 - HIP_Y, 0.032);
    mojariUpper.castShadow = true;
    legTraditionalGroup.add(mojariUpper);

    const mojariCurl = new THREE.Mesh(mojariTipGeo, goldMat);
    mojariCurl.rotation.x = -0.35;
    mojariCurl.position.set(0, 0.066 - HIP_Y, 0.102);
    legTraditionalGroup.add(mojariCurl);

    const ankle = new THREE.Mesh(ankleGeo, skinMat);
    ankle.position.set(0, 0.084 - HIP_Y, 0);
    legPivot.add(ankle);
    ankleMeshes.push(ankle);

    const payal = new THREE.Mesh(payalGeo, goldMat);
    payal.rotation.x = Math.PI / 2;
    payal.position.set(0, 0.072 - HIP_Y, 0);
    legPivot.add(payal);
    payalMeshes.push(payal);

    const leg = new THREE.Mesh(legGeo, pantPlainMat);
    leg.position.set(0, 0.25 - HIP_Y, 0);
    leg.castShadow = true;
    leg.receiveShadow = true;
    legPivot.add(leg);
    legMeshes.push(leg);

    return legPivot;
  };
  const leftLegPivot = makeLeg(1);
  const rightLegPivot = makeLeg(-1);

  // Trousers waist + Belt & Buckle (shirt-pants)
  const pantsWaistGroup = new THREE.Group();
  const hipMesh = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.185, 20, 14)),
    pantPlainMat,
  );
  hipMesh.scale.set(1.04, 0.64, 0.9);
  hipMesh.position.set(0, 0.42, 0);
  hipMesh.castShadow = true;
  pantsWaistGroup.add(hipMesh);

  const beltMesh = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.175, 0.024, 8, 24)),
    beltMat,
  );
  beltMesh.rotation.x = Math.PI / 2;
  beltMesh.scale.set(1.05, 0.92, 1);
  beltMesh.position.set(0, 0.475, 0);
  pantsWaistGroup.add(beltMesh);

  const buckleMesh = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.018, 0.026, 6, 8)),
    goldMat,
  );
  buckleMesh.rotation.z = Math.PI / 2;
  buckleMesh.position.set(0, 0.475, 0.165);
  pantsWaistGroup.add(buckleMesh);
  scaleGroup.add(pantsWaistGroup);

  // 2. Upper Body Pivot (breathes gently)
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.44, 0);
  scaleGroup.add(bodyGroup);

  const torsoMesh = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.172, 0.19, 10, 20)),
    topMat,
  );
  torsoMesh.position.set(0, 0.2, 0);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyGroup.add(torsoMesh);

  // Delicate Indian Gold Necklace / Haar (for Woman saree & kurti)
  const necklaceGroup = new THREE.Group();
  const neckChain = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.098, 0.011, 8, 22, Math.PI * 1.15)),
    goldMat,
  );
  neckChain.rotation.x = Math.PI / 2 + 0.48;
  neckChain.rotation.z = -0.15;
  neckChain.position.set(0, 0.352, 0.042);
  necklaceGroup.add(neckChain);
  const pendant = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.02, 10, 10)),
    bindiMat,
  );
  pendant.scale.set(1.0, 1.25, 0.55);
  pendant.position.set(0, 0.305, 0.142);
  necklaceGroup.add(pendant);
  bodyGroup.add(necklaceGroup);

  // --- Sculpted Dresses ---
  // A) Shirt-Pants (Man): crisp plain shirt + folded lapels + buttons + pocket
  const shirtDetailGroup = new THREE.Group();
  for (const side of [-1, 1]) {
    const collarWing = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.018, 0.068, 6, 10)),
      plainTopMat,
    );
    collarWing.rotation.set(0.35, 0, side * 0.65);
    collarWing.position.set(side * 0.055, 0.375, 0.115);
    shirtDetailGroup.add(collarWing);
  }
  const shirtCollarBack = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.088, 0.02, 8, 20)),
    plainTopMat,
  );
  shirtCollarBack.rotation.x = Math.PI / 2;
  shirtCollarBack.position.set(0, 0.39, -0.005);
  shirtDetailGroup.add(shirtCollarBack);
  for (let b = 0; b < 3; b++) {
    const btn = new THREE.Mesh(track(new THREE.SphereGeometry(0.013, 8, 8)), soleMat);
    btn.position.set(0, 0.31 - b * 0.075, 0.172);
    shirtDetailGroup.add(btn);
  }
  const pocket = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.024, 0.022, 4, 8)),
    blouseMat,
  );
  pocket.scale.set(1.1, 1.0, 0.4);
  pocket.position.set(-0.075, 0.26, 0.155);
  shirtDetailGroup.add(pocket);
  bodyGroup.add(shirtDetailGroup);

  // B) Saree (Woman): silk butti skirt + 5 front pleats + kamarbandh waist chain + zari border + twin-border pallu
  const sareeGroup = new THREE.Group();
  const sareeBlouse = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.168, 0.12, 10, 20)),
    blouseMat,
  );
  sareeBlouse.scale.set(0.96, 1.0, 0.91);
  sareeBlouse.position.set(0, 0.245, 0);
  sareeBlouse.castShadow = true;
  sareeGroup.add(sareeBlouse);

  const blouseNeck = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.086, 0.015, 8, 20)),
    goldMat,
  );
  blouseNeck.rotation.x = Math.PI / 2;
  blouseNeck.position.set(0, 0.365, 0.02);
  sareeGroup.add(blouseNeck);

  const midriffBand = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.148, 0.156, 0.055, 20)),
    skinMat,
  );
  midriffBand.scale.set(0.96, 1.0, 0.88);
  midriffBand.position.set(0, 0.105, 0);
  sareeGroup.add(midriffBand);

  const sareeSkirt = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.185, 0.272, 0.49, 28)),
    bottomMat,
  );
  sareeSkirt.scale.set(1.04, 1, 0.92);
  sareeSkirt.position.set(0, -0.15, 0);
  sareeSkirt.castShadow = true;
  sareeSkirt.receiveShadow = true;
  sareeGroup.add(sareeSkirt);

  // 5 layered Nivi saree pleats down the front
  const pleatGeo = track(new THREE.CapsuleGeometry(0.02, 0.4, 6, 10));
  for (const px of [-0.075, -0.038, 0, 0.038, 0.075]) {
    const pleat = new THREE.Mesh(pleatGeo, bottomMat);
    pleat.position.set(px, -0.15, 0.198);
    pleat.rotation.x = -0.165;
    pleat.scale.set(0.78, 1, 0.55);
    sareeGroup.add(pleat);
  }

  const sareeWaist = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.19, 0.038, 10, 24)),
    bottomMat,
  );
  sareeWaist.rotation.x = Math.PI / 2;
  sareeWaist.scale.set(1.04, 0.92, 1);
  sareeWaist.position.set(0, 0.068, 0);
  sareeGroup.add(sareeWaist);

  // Gold Kamarbandh waist chain + side tuck clasp
  const kamarbandh = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.196, 0.011, 8, 24)),
    goldMat,
  );
  kamarbandh.rotation.x = Math.PI / 2;
  kamarbandh.scale.set(1.05, 0.94, 1);
  kamarbandh.position.set(0, 0.075, 0.005);
  sareeGroup.add(kamarbandh);

  // Ornate Banarasi Zari Bottom Border (double banded)
  const sareeBorder = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.258, 0.276, 0.08, 28)),
    zariMat,
  );
  sareeBorder.scale.set(1.04, 1, 0.92);
  sareeBorder.position.set(0, -0.355, 0);
  sareeGroup.add(sareeBorder);

  // Rich Nivi Pallu with twin gold zari borders + back pleated drape
  const palluFront = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.075, 0.35, 8, 14)),
    topMat,
  );
  palluFront.position.set(-0.01, 0.215, 0.145);
  palluFront.rotation.z = 0.6;
  palluFront.scale.set(1.15, 1.0, 0.44);
  sareeGroup.add(palluFront);

  for (const offset of [-0.044, 0.044]) {
    const zariEdge = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.016, 0.35, 6, 10)),
      zariMat,
    );
    zariEdge.position.set(-0.01 + offset * 0.85, 0.215 - offset * 0.6, 0.155);
    zariEdge.rotation.z = 0.6;
    zariEdge.scale.set(0.85, 1.0, 0.45);
    sareeGroup.add(zariEdge);
  }

  const palluPin = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.02, 10, 10)),
    goldMat,
  );
  palluPin.position.set(-0.14, 0.335, 0.105);
  sareeGroup.add(palluPin);

  const palluShoulder = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.09, 14, 12)),
    topMat,
  );
  palluShoulder.scale.set(1.12, 0.85, 1.25);
  palluShoulder.position.set(-0.145, 0.355, 0);
  sareeGroup.add(palluShoulder);

  const palluTail = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.082, 0.36, 8, 12)),
    topMat,
  );
  palluTail.position.set(-0.14, 0.11, -0.155);
  palluTail.rotation.z = 0.14;
  palluTail.scale.set(1.1, 1.0, 0.42);
  sareeGroup.add(palluTail);

  const palluTailBorder = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.165, 0.07, 0.05)),
    zariMat,
  );
  palluTailBorder.position.set(-0.165, -0.09, -0.16);
  palluTailBorder.rotation.z = 0.14;
  sareeGroup.add(palluTailBorder);
  bodyGroup.add(sareeGroup);

  // C) Kurti (Woman): Anarkali flared silk-butti kurti + embroidered yoke + Bandhani dupatta with tassels
  const kurtiGroup = new THREE.Group();
  const kurtiSkirt = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.174, 0.282, 0.42, 28)),
    topMat,
  );
  kurtiSkirt.scale.set(1.02, 1, 0.9);
  kurtiSkirt.position.set(0, -0.075, 0);
  kurtiSkirt.castShadow = true;
  kurtiSkirt.receiveShadow = true;
  kurtiGroup.add(kurtiSkirt);

  // Vertical Anarkali Kali pleats
  const kaliGeo = track(new THREE.CapsuleGeometry(0.018, 0.35, 6, 8));
  for (const angle of [-0.55, -0.25, 0, 0.25, 0.55]) {
    const kali = new THREE.Mesh(kaliGeo, goldMat);
    kali.position.set(Math.sin(angle) * 0.2, -0.08, Math.cos(angle) * 0.195);
    kali.rotation.x = -0.22;
    kali.rotation.z = -angle * 0.32;
    kali.scale.set(0.35, 1.0, 0.3);
    kurtiGroup.add(kali);
  }

  // Ornate embroidered chest yoke + buttons
  const kurtiYoke = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.108, 0.082, 0.15, 16)),
    zariMat,
  );
  kurtiYoke.scale.set(1.0, 1.0, 0.5);
  kurtiYoke.position.set(0, 0.28, 0.135);
  kurtiGroup.add(kurtiYoke);

  for (let b = 0; b < 3; b++) {
    const bead = new THREE.Mesh(track(new THREE.SphereGeometry(0.013, 8, 8)), goldMat);
    bead.position.set(0, 0.325 - b * 0.046, 0.184);
    kurtiGroup.add(bead);
  }

  const kurtiCollar = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.088, 0.019, 8, 20)),
    goldMat,
  );
  kurtiCollar.rotation.x = Math.PI / 2;
  kurtiCollar.position.set(0, 0.378, 0.012);
  kurtiGroup.add(kurtiCollar);

  const kurtiHem = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.268, 0.285, 0.055, 28)),
    zariMat,
  );
  kurtiHem.scale.set(1.02, 1, 0.9);
  kurtiHem.position.set(0, -0.26, 0);
  kurtiGroup.add(kurtiHem);

  // Bandhani Dupatta draped gracefully around neck & over shoulders with gold tassel ends
  const dupattaScarf = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.158, 0.038, 8, 22, Math.PI * 1.15)),
    dupattaMat,
  );
  dupattaScarf.rotation.x = Math.PI / 2 + 0.55;
  dupattaScarf.rotation.z = -0.15;
  dupattaScarf.position.set(0, 0.275, 0.025);
  kurtiGroup.add(dupattaScarf);
  for (const side of [-1, 1]) {
    const end = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.038, 0.24, 6, 10)),
      dupattaMat,
    );
    end.position.set(side * 0.128, 0.11, -0.135);
    end.scale.set(1.0, 1.0, 0.46);
    kurtiGroup.add(end);

    const tassel = new THREE.Mesh(track(new THREE.ConeGeometry(0.028, 0.05, 8)), goldMat);
    tassel.rotation.x = Math.PI;
    tassel.position.set(side * 0.128, -0.04, -0.135);
    kurtiGroup.add(tassel);
  }
  bodyGroup.add(kurtiGroup);

  // D) Kurta (Man): Silk-butti kurta + mandarin collar + embroidered sherwani placket + silk Angavastram stole
  const kurtaGroup = new THREE.Group();
  const kurtaSkirt = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.192, 0.232, 0.36, 24)),
    topMat,
  );
  kurtaSkirt.scale.set(1.06, 1, 0.88);
  kurtaSkirt.position.set(0, -0.055, 0);
  kurtaSkirt.castShadow = true;
  kurtaSkirt.receiveShadow = true;
  kurtaGroup.add(kurtaSkirt);

  const kurtaMandarin = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.088, 0.092, 0.055, 18, 1, true)),
    zariMat,
  );
  kurtaMandarin.position.set(0, 0.396, 0);
  kurtaGroup.add(kurtaMandarin);

  const kurtaPlacket = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.028, 0.2, 6, 10)),
    zariMat,
  );
  kurtaPlacket.scale.set(1.0, 1.0, 0.45);
  kurtaPlacket.position.set(0, 0.255, 0.172);
  kurtaGroup.add(kurtaPlacket);

  for (let b = 0; b < 4; b++) {
    const btn = new THREE.Mesh(track(new THREE.SphereGeometry(0.013, 8, 8)), goldMat);
    btn.position.set(0, 0.328 - b * 0.05, 0.186);
    kurtaGroup.add(btn);
  }

  const kurtaHem = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.224, 0.234, 0.045, 24)),
    zariMat,
  );
  kurtaHem.scale.set(1.06, 1, 0.88);
  kurtaHem.position.set(0, -0.215, 0);
  kurtaGroup.add(kurtaHem);

  // Traditional Cream & Gold Angavastram Silk Stole over left shoulder
  const stoleFront = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.05, 0.3, 8, 12)),
    dupattaMat,
  );
  stoleFront.scale.set(1.1, 1.0, 0.38);
  stoleFront.position.set(-0.115, 0.16, 0.148);
  stoleFront.rotation.z = 0.08;
  kurtaGroup.add(stoleFront);

  const stoleShoulder = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.068, 12, 10)),
    dupattaMat,
  );
  stoleShoulder.scale.set(1.1, 0.72, 1.35);
  stoleShoulder.position.set(-0.125, 0.365, 0);
  kurtaGroup.add(stoleShoulder);

  const stoleBack = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.05, 0.3, 8, 12)),
    dupattaMat,
  );
  stoleBack.scale.set(1.1, 1.0, 0.38);
  stoleBack.position.set(-0.115, 0.16, -0.148);
  kurtaGroup.add(stoleBack);

  for (const sz of [0.155, -0.155]) {
    const stoleZari = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.11, 0.045, 0.036)),
      zariMat,
    );
    stoleZari.position.set(-0.105, -0.005, sz);
    kurtaGroup.add(stoleZari);
  }
  bodyGroup.add(kurtaGroup);

  // Soft tailored arms (shoulder + sleeve + zari cuff + forearm + bangles/watch + hand)
  const shoulderGeo = track(new THREE.SphereGeometry(0.064, 14, 12));
  const shortSleeveGeo = track(new THREE.CapsuleGeometry(0.058, 0.055, 8, 14));
  const longSleeveGeo = track(new THREE.CapsuleGeometry(0.056, 0.135, 8, 14));
  const cuffGeo = track(new THREE.TorusGeometry(0.056, 0.013, 8, 16));
  const forearmGeo = track(new THREE.CapsuleGeometry(0.048, 0.075, 8, 12));
  const bangleGeo = track(new THREE.TorusGeometry(0.052, 0.01, 8, 16));
  const handGeo = track(new THREE.SphereGeometry(0.056, 14, 12));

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

    const shoulder = new THREE.Mesh(shoulderGeo, topMat);
    shoulder.castShadow = true;
    pivot.add(shoulder);

    const shortSleeve = new THREE.Mesh(shortSleeveGeo, topMat);
    shortSleeve.position.set(0, -0.055, 0);
    shortSleeve.castShadow = true;
    pivot.add(shortSleeve);

    const longSleeve = new THREE.Mesh(longSleeveGeo, topMat);
    longSleeve.position.set(0, -0.095, 0);
    longSleeve.castShadow = true;
    pivot.add(longSleeve);

    const cuff = new THREE.Mesh(cuffGeo, zariMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.158, 0);
    pivot.add(cuff);

    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.position.set(0, -0.145, 0);
    forearm.castShadow = true;
    pivot.add(forearm);

    const bangles: THREE.Mesh[] = [];
    for (const by of [-0.165, -0.185]) {
      const bangle = new THREE.Mesh(bangleGeo, goldMat);
      bangle.rotation.x = Math.PI / 2;
      bangle.position.set(0, by, 0);
      pivot.add(bangle);
      bangles.push(bangle);
    }

    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.set(0, -0.225, 0);
    hand.castShadow = true;
    pivot.add(hand);

    bodyGroup.add(pivot);
    armParts.push({ pivot, shoulder, shortSleeve, longSleeve, cuff, forearm, bangles });
    return pivot;
  };
  const leftArmPivot = makeArm(1);
  const rightArmPivot = makeArm(-1);

  // Neck
  const neck = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.068, 0.08, 0.095, 16)),
    skinMat,
  );
  neck.position.set(0, 0.415, 0);
  neck.castShadow = true;
  bodyGroup.add(neck);

  // 3. Expressive Rounded Head (Round / Oval / Square) + Jhumkas & Bindi
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.675, 0);
  bodyGroup.add(headGroup);

  const headMesh = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.285, 28, 22)),
    skinMat,
  );
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  const roundCheekGroup = new THREE.Group();
  const cheekGeo = track(new THREE.SphereGeometry(0.14, 16, 12));
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(cheekGeo, skinMat);
    cheek.scale.set(1.05, 0.88, 0.92);
    cheek.position.set(side * 0.145, -0.065, 0.115);
    roundCheekGroup.add(cheek);
  }
  headGroup.add(roundCheekGroup);

  const ovalChin = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.155, 20, 14)),
    skinMat,
  );
  ovalChin.scale.set(0.92, 0.86, 0.92);
  ovalChin.position.set(0, -0.15, 0.055);
  ovalChin.castShadow = true;
  headGroup.add(ovalChin);

  const squareJawGroup = new THREE.Group();
  const jawBar = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.105, 0.22, 10, 16)),
    skinMat,
  );
  jawBar.rotation.z = Math.PI / 2;
  jawBar.scale.set(1.0, 1.0, 1.18);
  jawBar.position.set(0, -0.145, 0.065);
  jawBar.castShadow = true;
  squareJawGroup.add(jawBar);
  for (const side of [-1, 1]) {
    const jawCorner = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.12, 16, 12)),
      skinMat,
    );
    jawCorner.position.set(side * 0.145, -0.11, 0.05);
    jawCorner.castShadow = true;
    squareJawGroup.add(jawCorner);
  }
  headGroup.add(squareJawGroup);

  const earGeo = track(new THREE.SphereGeometry(0.056, 14, 12));
  const jhumkaBellGeo = track(new THREE.ConeGeometry(0.028, 0.04, 10));
  const jhumkaPearlGeo = track(new THREE.SphereGeometry(0.015, 8, 8));
  const ears: THREE.Mesh[] = [];
  const jhumkas: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.65, 1.0, 0.8);
    ear.position.set(side * 0.295, -0.015, -0.01);
    headGroup.add(ear);
    ears.push(ear);

    const jhumka = new THREE.Group();
    jhumka.position.set(side * 0.298, -0.072, 0);
    const bell = new THREE.Mesh(jhumkaBellGeo, goldMat);
    jhumka.add(bell);
    const pearl = new THREE.Mesh(jhumkaPearlGeo, jasmineMat);
    pearl.position.set(0, -0.025, 0);
    jhumka.add(pearl);
    headGroup.add(jhumka);
    jhumkas.push(jhumka);
  }

  // Facial features
  const faceGroup = new THREE.Group();
  headGroup.add(faceGroup);

  const nose = new THREE.Mesh(track(new THREE.SphereGeometry(0.024, 12, 10)), skinMat);
  nose.position.set(0, -0.03, 0.282);
  faceGroup.add(nose);

  const bindiMesh = new THREE.Mesh(track(new THREE.SphereGeometry(0.017, 12, 10)), bindiMat);
  bindiMesh.scale.set(1, 1, 0.42);
  bindiMesh.position.set(0, 0.095, 0.28);
  faceGroup.add(bindiMesh);

  const blushMeshes: THREE.Mesh[] = [];
  const blushGeo = track(new THREE.SphereGeometry(0.042, 12, 10));
  for (const side of [-1, 1]) {
    const blush = new THREE.Mesh(blushGeo, blushMat);
    blush.scale.set(1.15, 0.56, 0.35);
    blush.position.set(side * 0.142, -0.06, 0.244);
    faceGroup.add(blush);
    blushMeshes.push(blush);
  }

  const smile = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.038, 0.0085, 8, 16, Math.PI)),
    eyeDarkMat,
  );
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.08, 0.264);
  faceGroup.add(smile);

  const scleraGeo = track(new THREE.SphereGeometry(0.056, 16, 12));
  const pupilGeo = track(new THREE.SphereGeometry(0.046, 16, 12));
  const glintGeo = track(new THREE.SphereGeometry(0.016, 10, 8));
  const makeEye = (x: number) => {
    const eg = new THREE.Group();
    eg.position.set(x, 0.02, 0.25);
    const sclera = new THREE.Mesh(scleraGeo, eyeWhiteMat);
    sclera.scale.set(0.95, 1.05, 0.36);
    eg.add(sclera);
    const pupil = new THREE.Mesh(pupilGeo, eyeDarkMat);
    pupil.scale.set(0.86, 1.02, 0.38);
    pupil.position.set(0, -0.003, 0.012);
    eg.add(pupil);
    const glint = new THREE.Mesh(glintGeo, eyeShineMat);
    glint.position.set(0.014, 0.02, 0.028);
    eg.add(glint);
    faceGroup.add(eg);
  };
  makeEye(0.102);
  makeEye(-0.102);

  const lidGeo = track(new THREE.SphereGeometry(0.062, 14, 10));
  const lashGeo = track(new THREE.CapsuleGeometry(0.009, 0.058, 4, 8));
  const makeEyelid = (x: number): THREE.Group => {
    const lid = new THREE.Group();
    lid.position.set(x, 0.072, 0.26);
    const flap = new THREE.Mesh(lidGeo, skinMat);
    flap.scale.set(1.0, 0.95, 0.42);
    flap.position.set(0, -0.05, 0);
    lid.add(flap);
    const lash = new THREE.Mesh(lashGeo, eyeDarkMat);
    lash.rotation.z = Math.PI / 2;
    lash.position.set(0, -0.095, 0.012);
    lid.add(lash);
    lid.scale.y = 0.05;
    faceGroup.add(lid);
    return lid;
  };
  const leftEyelid = makeEyelid(0.102);
  const rightEyelid = makeEyelid(-0.102);

  const browGeo = track(new THREE.CapsuleGeometry(0.011, 0.052, 4, 8));
  const brows: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.rotation.z = Math.PI / 2 + side * 0.1;
    brow.position.set(side * 0.102, 0.105, 0.262);
    faceGroup.add(brow);
    brows.push(brow);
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
    const m = new THREE.Mesh(track(new THREE.SphereGeometry(r, 18, 14)), mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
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
  const longBack = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.24, 0.34, 10, 18)),
    hairMat,
  );
  longBack.scale.set(1.18, 1.0, 0.56);
  longBack.position.set(0, -0.17, -0.185);
  longBack.castShadow = true;
  hairLong.add(longBack);
  const sideLockGeo = track(new THREE.CapsuleGeometry(0.075, 0.26, 8, 14));
  for (const side of [-1, 1]) {
    const lock = new THREE.Mesh(sideLockGeo, hairMat);
    lock.position.set(side * 0.255, -0.11, 0.02);
    lock.castShadow = true;
    hairLong.add(lock);
  }
  headGroup.add(hairLong);

  const hairBun = new THREE.Group();
  addPuff(hairBun, 0.305, 0, 0.088, -0.02, 1.07, 0.84, 1.02);
  addPuff(hairBun, 0.14, 0.12, 0.17, 0.12, 1.18, 0.48, 0.78);
  addPuff(hairBun, 0.14, -0.12, 0.17, 0.12, 1.18, 0.48, 0.78);
  addPuff(hairBun, 0.135, 0, 0.22, -0.26, 1.06, 0.98, 1.0);
  const band = new THREE.Mesh(track(new THREE.TorusGeometry(0.098, 0.022, 8, 16)), goldMat);
  band.position.set(0, 0.205, -0.21);
  band.rotation.x = Math.PI / 2 - 0.5;
  hairBun.add(band);

  // Jasmine Gajra flower garland circling the bun for Woman
  const gajraGroup = new THREE.Group();
  const petalGeo = track(new THREE.SphereGeometry(0.025, 8, 8));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, jasmineMat);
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
    skinMat.color.set(traits.skinTone);
    hairMat.color.set(traits.hairColor);

    baseColor.set(traits.dressColor);
    darkerColor.copy(baseColor).offsetHSL(0, 0.05, -0.15);
    softLightColor.copy(baseColor).offsetHSL(0, -0.14, 0.28);

    topMat.color.copy(baseColor);
    plainTopMat.color.copy(baseColor);
    blouseMat.color.copy(darkerColor);
    if (traits.outfitStyle === 'kurta') {
      dupattaMat.color.set('#F8F0DC');
    } else {
      dupattaMat.color.copy(softLightColor);
    }
    bottomMat.color.copy(baseColor);
    pantPlainMat.color.set(traits.outfitStyle === 'shirt-pants' ? '#2A3240' : '#F4EAD2');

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

  const update = (
    elapsedSec: number,
    dt: number,
    reducedMotion: boolean,
    isWalking = false,
  ) => {
    if (reducedMotion) {
      walkBlend = 0;
      scaleGroup.position.y = 0;
      bodyGroup.position.y = 0.44;
      bodyGroup.rotation.set(0, 0, 0);
      bodyGroup.scale.set(1, 1, 1);
      leftLegPivot.rotation.set(0, 0, 0);
      rightLegPivot.rotation.set(0, 0, 0);
      leftArmPivot.rotation.set(0, 0, 0.1);
      rightArmPivot.rotation.set(0, 0, -0.1);
      headGroup.rotation.y = 0;
      leftEyelid.scale.y = 0.05;
      rightEyelid.scale.y = 0.05;
      return;
    }

    walkBlend = THREE.MathUtils.damp(walkBlend, isWalking ? 1 : 0, isWalking ? 14 : 12, dt);
    if (isWalking) {
      walkPhase += dt * 9.5;
    } else if (walkBlend > 0.02) {
      walkPhase += dt * 6;
    } else {
      walkPhase = 0;
    }

    const stride = Math.sin(walkPhase);
    const legSwingAmp = (isSareeOutfit ? 0.24 : 0.62) * walkBlend;
    const armSwingAmp = 0.52 * walkBlend;
    const strideBounce = Math.abs(stride) * 0.055 * walkBlend;

    leftLegPivot.rotation.x = -stride * legSwingAmp;
    rightLegPivot.rotation.x = stride * legSwingAmp;

    const breath = Math.sin(elapsedSec * 2.1);
    bodyGroup.position.y = 0.44 + breath * 0.014;
    bodyGroup.rotation.z = stride * 0.035 * walkBlend;
    bodyGroup.rotation.x = 0.04 * walkBlend;
    bodyGroup.scale.set(1 + breath * 0.012, 1 + breath * 0.015, 1 + breath * 0.012);
    leftArmPivot.rotation.set(stride * armSwingAmp, 0, 0.12 + breath * 0.03);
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

  return { rootGroup, hitBox, applyTraits, setSelected, triggerWave, update };
}
