import * as THREE from 'three';
import {
  BedStyle,
  BowlStyle,
  DecorCustomization,
  FloorStyle,
  HouseCustomization,
  LampStyle,
  PlantStyle,
  PosterStyle,
  RugStyle,
  WallStyle,
} from '../../../types/customization';
import { RoomColorOverrides } from '../../../types/family';
import {
  buildRoomDisplayShelf,
  DisplayShelfSlot,
} from './voxelDisplayShelf';
import {
  buildLivingRoomDetails,
  LivingRoomDetailsState,
} from './voxelLivingRoomDetails';
import { TvSlideEntry } from './voxelTvScreen';
import { VoxelResourceTracker } from './voxelMaterials';
import { createVoxelPixelTextures } from './voxelPixelTextures';

export interface VoxelRoomRefs {
  roomGroup: THREE.Group;
  floorCollider: THREE.Mesh;
  skyMesh: THREE.Mesh;
  skyMaterial: THREE.MeshBasicMaterial;
  windowBeamMesh: THREE.Mesh;
  windowBeamMaterial: THREE.MeshBasicMaterial;
  treatGroup: THREE.Group;
  bedCushionGroup: THREE.Group;
  plantGroup: THREE.Group;
  plantLeavesGroup: THREE.Group;
  lampShadeMaterial: THREE.MeshStandardMaterial;
  lampBulbMaterial: THREE.MeshStandardMaterial;
  lampLight: THREE.PointLight;
  cloudGroups: THREE.Group[];
  nightSkyGroup: THREE.Group;
  starMeshes: THREE.Mesh[];
  lampHitBox: THREE.Mesh;
  plantHitBox: THREE.Mesh;
  windowHitBox: THREE.Mesh;
  phoneHitBox?: THREE.Mesh;
  tvHitBox?: THREE.Mesh;
  radioHitBox?: THREE.Mesh;
  wallArtHitBox?: THREE.Mesh;
  shelfHitBox?: THREE.Mesh;
  shelfSlots?: DisplayShelfSlot[];
  setShelfPlacementHighlight?: (active: boolean, occupiedKeys: Set<string>) => void;
  bedSpot: THREE.Vector3;
  bowlSpot: THREE.Vector3;
  windowSpot: THREE.Vector3;
  rugSpot: THREE.Vector3;
  setStudyDeskVisible?: (visible: boolean) => void;
  applyDecorAndHouse: (decor: DecorCustomization, house: HouseCustomization) => void;
  setTvSlideshow?: (active: boolean, slides: TvSlideEntry[]) => void;
  disposeTvSlideshow?: () => void;
  updateDetails?: (
    elapsedSec: number,
    lightsOff: boolean,
    reducedMotion: boolean,
    state?: LivingRoomDetailsState,
  ) => void;
}

const WALL_PALETTES: Record<
  WallStyle,
  { wall: string; cap: string; curtain: string; curtainFold: string }
> = {
  cream: { wall: '#EAE4D3', cap: '#D5CDBA', curtain: '#C65A45', curtainFold: '#A84533' },
  sage: { wall: '#C7D6BE', cap: '#B1C2A6', curtain: '#D98A4E', curtainFold: '#B56E39' },
  peach: { wall: '#EFD0BC', cap: '#D9B7A2', curtain: '#4D7A94', curtainFold: '#385E75' },
  slate: { wall: '#58637A', cap: '#465066', curtain: '#D6A656', curtainFold: '#B3853B' },
};

const BED_PALETTES: Record<
  BedStyle,
  { blanket: string; pillow: string; bolsterAccent: string }
> = {
  classic: { blanket: '#B93524', pillow: '#F6F2E8', bolsterAccent: '#9A291A' },
  mint: { blanket: '#4D9B8E', pillow: '#F4F7EE', bolsterAccent: '#36756B' },
  sunny: { blanket: '#E4A82A', pillow: '#FFF6DC', bolsterAccent: '#C6891B' },
  berry: { blanket: '#7A4972', pillow: '#F4E8F1', bolsterAccent: '#5D3556' },
};

const BOWL_PALETTES: Record<BowlStyle, { food: string; water: string }> = {
  classic: { food: '#B93524', water: '#3D6B8E' },
  teal: { food: '#3B9B96', water: '#E39A28' },
  cream: { food: '#EFE8D6', water: '#58637A' },
  gold: { food: '#E6A825', water: '#36517A' },
};

const LAMP_SHADE_PALETTES: Record<LampStyle, { color: string; emissive: string }> = {
  cream: { color: '#F6E7C1', emissive: '#FFBA5A' },
  coral: { color: '#E8806A', emissive: '#FF9A73' },
  sage: { color: '#A5C9A3', emissive: '#D6F09E' },
  off: { color: '#C5BDAC', emissive: '#FFBA5A' },
};

const FLOOR_PALETTES: Record<FloorStyle, [string, string, string, string]> = {
  wood: ['#DFC498', '#D4B586', '#C8A473', '#DFC498'],
  checker: ['#F2EBDC', '#6D4930', '#F2EBDC', '#6D4930'],
  stone: ['#7B838E', '#8D96A1', '#69717C', '#838C98'],
  tatami: ['#B8C183', '#AAB474', '#4B5E3D', '#C2CA90'],
};

export function buildVoxelRoom(
  tracker: VoxelResourceTracker,
  colorOverrides?: RoomColorOverrides,
): VoxelRoomRefs {
  const roomGroup = new THREE.Group();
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

  // Matte Voxel Materials with crisp NearestFilter pixel-art surface textures
  const pxTex = createVoxelPixelTextures(tracker);
  const slabEarthMat = tracker.makeMat('#5A3D28', { roughness: 0.95, map: pxTex.woodGrain });
  const slabMidMat = tracker.makeMat('#6D4930', { roughness: 0.93, map: pxTex.woodGrain });
  const slabRimMat = tracker.makeMat('#7D5236', { roughness: 0.9, map: pxTex.woodGrain });

  const floorMats = [
    tracker.makeMat('#DFC498', { roughness: 0.88, map: pxTex.woodGrain }),
    tracker.makeMat('#D4B586', { roughness: 0.89, map: pxTex.woodGrain }),
    tracker.makeMat('#C8A473', { roughness: 0.9, map: pxTex.woodGrain }),
    tracker.makeMat('#DFC498', { roughness: 0.88, map: pxTex.woodGrain }),
  ];

  const wallMat = tracker.makeMat('#EAE4D3', { roughness: 0.94, map: pxTex.wallPlaster });
  const wallCapMat = tracker.makeMat('#D5CDBA', { roughness: 0.94, map: pxTex.wallPlaster });
  const trimMat = tracker.makeMat('#7D5236', { roughness: 0.88, map: pxTex.woodGrain });
  const baseboardTopMat = tracker.makeMat('#926344', { roughness: 0.88, map: pxTex.woodGrain });
  const curtainMat = tracker.makeMat('#C65A45', { roughness: 0.94, map: pxTex.wovenFabric });
  const curtainFoldMat = tracker.makeMat('#A84533', { roughness: 0.95, map: pxTex.wovenFabric });

  const rugBorderMat = tracker.makeMat('#B93524', { roughness: 0.95, map: pxTex.wovenFabric });
  const rugCreamMat = tracker.makeMat('#F6F2E8', { roughness: 0.95, map: pxTex.wovenFabric });
  const rugCenterMat = tracker.makeMat('#D88B68', { roughness: 0.95, map: pxTex.wovenFabric });
  const rugCheckerAltMat = tracker.makeMat('#3D6B8E', { roughness: 0.95, map: pxTex.wovenFabric });
  const rugSolidMat = tracker.makeMat('#689A78', { roughness: 0.95, map: pxTex.wovenFabric });

  const pillowMat = tracker.makeMat('#F6F2E8', { roughness: 0.92, map: pxTex.wovenFabric });
  const blanketMat = tracker.makeMat('#B93524', { roughness: 0.92, map: pxTex.wovenFabric });
  const bolsterAccentMat = tracker.makeMat('#9A291A', { roughness: 0.92, map: pxTex.wovenFabric });

  const bowlMat = tracker.makeMat('#B93524', { roughness: 0.82, map: pxTex.terracotta });
  const waterBowlMat = tracker.makeMat('#3D6B8E', { roughness: 0.82, map: pxTex.terracotta });
  const waterSurfaceMat = tracker.makeMat('#6AB2E2', { roughness: 0.35 });
  const bowlInsideMat = tracker.makeMat('#36332D', { roughness: 0.9 });
  const treatMat = tracker.makeMat('#F4B41B', { roughness: 0.85, map: pxTex.terracotta });

  const potMat = tracker.makeMat('#B85D3B', { roughness: 0.9, map: pxTex.terracotta });
  const soilMat = tracker.makeMat('#473121', { roughness: 0.95, map: pxTex.terracotta });
  const leafDarkMat = tracker.makeMat('#437A3D', { roughness: 0.9, map: pxTex.foliage });
  const leafLightMat = tracker.makeMat('#68A84C', { roughness: 0.9, map: pxTex.foliage });
  const cactusMat = tracker.makeMat('#4F8B45', { roughness: 0.9, map: pxTex.foliage });
  const fernMat = tracker.makeMat('#5A9E52', { roughness: 0.9, map: pxTex.foliage });

  const bookRedMat = tracker.makeMat('#B93524', { roughness: 0.9 });
  const bookBlueMat = tracker.makeMat('#3D6B8E', { roughness: 0.9 });
  const bookGoldMat = tracker.makeMat('#F4B41B', { roughness: 0.9 });
  const posterNightSkyMat = tracker.makeMat('#283357', { roughness: 0.9 });
  const posterSunsetSkyMat = tracker.makeMat('#E37C58', { roughness: 0.9 });
  const posterSunsetBandMat = tracker.makeMat('#F3B363', { roughness: 0.9 });
  const posterSilhouetteMat = tracker.makeMat('#3A293B', { roughness: 0.9 });

  const tableMat = tracker.makeMat('#8A5C3D', { roughness: 0.9, map: pxTex.woodGrain });
  const lampBaseMat = tracker.makeMat('#36332D', { roughness: 0.85 });
  const lampShadeMat = tracker.makeMat('#F6E7C1', {
    roughness: 0.82,
    emissive: '#FFBA5A',
    emissiveIntensity: 0,
  });
  const lampBulbMat = tracker.makeMat('#FFF1C4', {
    roughness: 0.5,
    emissive: '#FFD07A',
    emissiveIntensity: 0,
  });
  const cloudMat = tracker.makeMat('#FFFFFF', {
    roughness: 0.95,
    emissive: '#DDE8F8',
    emissiveIntensity: 0.2,
  });
  const moonMat = tracker.makeMat('#FFF4C8', {
    roughness: 0.7,
    emissive: '#FFE89E',
    emissiveIntensity: 0.85,
  });
  const starMat = tracker.makeMat('#FFF8D6', {
    roughness: 0.6,
    emissive: '#FFE58A',
    emissiveIntensity: 0.9,
  });

  // 1. Thick Cutaway Floor Base (multi-layered earth + rim, top strictly at y = 0.00)
  addBlock(roomGroup, 6.56, 0.28, 6.56, 0, -0.34, 0, slabEarthMat, true, true);
  addBlock(roomGroup, 6.64, 0.14, 6.64, 0, -0.15, 0, slabMidMat, true, true);
  addBlock(roomGroup, 6.72, 0.08, 6.72, 0, -0.04, 0, slabRimMat, true, true);

  // Swappable 12x12 Floor Tiles (wood planks, checker, stone, or tatami — top at y = 0.04)
  const floorCols = 12;
  const floorRows = 12;
  const tileSpan = 6.4 / floorCols;
  const floorTiles: { mesh: THREE.Mesh; col: number; row: number }[] = [];

  for (let col = 0; col < floorCols; col++) {
    for (let row = 0; row < floorRows; row++) {
      const mat = floorMats[(col + Math.floor(row / 3)) % 3];
      const mesh = addBlock(
        roomGroup,
        tileSpan - 0.012,
        0.04,
        tileSpan - 0.012,
        -3.2 + col * tileSpan + tileSpan / 2,
        0.02,
        -3.2 + row * tileSpan + tileSpan / 2,
        mat,
        false,
        true,
      );
      floorTiles.push({ mesh, col, row });
    }
  }

  // Invisible flat floor collider for raycasting at y = 0.045
  const floorColliderGeo = tracker.trackGeometry(new THREE.PlaneGeometry(6.4, 6.4));
  const floorColliderMat = new THREE.MeshBasicMaterial({ visible: false });
  tracker.materials.push(floorColliderMat);
  const floorCollider = new THREE.Mesh(floorColliderGeo, floorColliderMat);
  floorCollider.rotation.x = -Math.PI / 2;
  floorCollider.position.y = 0.045;
  roomGroup.add(floorCollider);

  // 2. Two Thick Corner Walls + Crisp Baseboards
  const wallH = 3.2;
  const wallT = 0.34;
  addBlock(roomGroup, 6.72, wallH, wallT, 0, wallH / 2 + 0.02, -3.35, wallMat, true, true);
  addBlock(roomGroup, 6.78, 0.1, wallT + 0.06, 0, wallH + 0.05, -3.35, wallCapMat, true, true);
  addBlock(roomGroup, 6.4, 0.18, 0.08, 0, 0.13, -3.14, trimMat, true, true);
  addBlock(roomGroup, 6.4, 0.05, 0.1, 0, 0.235, -3.13, baseboardTopMat, true, true);

  addBlock(roomGroup, wallT, 1.02, 6.72, -3.35, 0.53, 0, wallMat, true, true);
  addBlock(roomGroup, wallT, 0.82, 6.72, -3.35, 2.81, 0, wallMat, true, true);
  addBlock(roomGroup, wallT, 1.4, 2.41, -3.35, 1.72, -2.155, wallMat, true, true);
  addBlock(roomGroup, wallT, 1.4, 2.41, -3.35, 1.72, 2.155, wallMat, true, true);
  addBlock(roomGroup, wallT + 0.06, 0.1, 6.78, -3.35, wallH + 0.05, 0, wallCapMat, true, true);
  addBlock(roomGroup, 0.08, 0.18, 6.4, -3.14, 0.13, 0, trimMat, true, true);
  addBlock(roomGroup, 0.1, 0.05, 6.4, -3.13, 0.235, 0, baseboardTopMat, true, true);
  // Crisp corner wooden post & peg molding where both walls meet
  addBlock(roomGroup, 0.12, 3.16, 0.12, -3.13, 1.62, -3.13, trimMat, true, true);
  addBlock(roomGroup, 0.15, 0.07, 0.15, -3.12, 3.18, -3.12, baseboardTopMat, true, true);

  // Window frame, deep sill, mullions, brass latch, sill cactus, sill mug, and cloth curtains
  addBlock(roomGroup, 0.54, 0.12, 2.24, -3.26, 1.02, 0, trimMat, true, true);
  addBlock(roomGroup, 0.38, 0.1, 2.08, -3.35, 2.38, 0, trimMat, true, true);
  addBlock(roomGroup, 0.38, 1.38, 0.1, -3.35, 1.7, -0.95, trimMat, true, true);
  addBlock(roomGroup, 0.38, 1.38, 0.1, -3.35, 1.7, 0.95, trimMat, true, true);
  addBlock(roomGroup, 0.12, 1.3, 0.08, -3.35, 1.7, 0, trimMat, true, true);
  addBlock(roomGroup, 0.12, 0.08, 1.85, -3.35, 1.7, 0, trimMat, true, true);
  // Tiny window latch accent on center mullion
  addBlock(roomGroup, 0.05, 0.1, 0.05, -3.26, 1.7, 0.07, bookGoldMat, false, false);

  const sillCactus = new THREE.Group();
  sillCactus.position.set(-3.12, 1.08, 0.68);
  addBlock(sillCactus, 0.22, 0.18, 0.22, 0, 0.09, 0, potMat);
  addBlock(sillCactus, 0.26, 0.05, 0.26, 0, 0.19, 0, potMat);
  addBlock(sillCactus, 0.18, 0.03, 0.18, 0, 0.21, 0, soilMat);
  addBlock(sillCactus, 0.12, 0.24, 0.12, 0, 0.31, 0, cactusMat);
  addBlock(sillCactus, 0.08, 0.1, 0.08, 0, 0.33, 0.09, leafLightMat);
  addBlock(sillCactus, 0.07, 0.06, 0.07, 0, 0.45, 0, bookGoldMat);
  roomGroup.add(sillCactus);

  // Tiny pixel mug on opposite side of window sill
  const sillMug = new THREE.Group();
  sillMug.position.set(-3.12, 1.08, -0.72);
  addBlock(sillMug, 0.15, 0.16, 0.15, 0, 0.08, 0, rugCreamMat);
  addBlock(sillMug, 0.16, 0.04, 0.16, 0, 0.09, 0, bookRedMat);
  addBlock(sillMug, 0.04, 0.09, 0.06, 0, 0.08, -0.09, rugCreamMat);
  addBlock(sillMug, 0.11, 0.02, 0.11, 0, 0.165, 0, slabEarthMat, false, false);
  roomGroup.add(sillMug);

  // Curtain rod + gold end finials
  addBlock(roomGroup, 0.07, 0.07, 2.7, -3.09, 2.52, 0, trimMat);
  addBlock(roomGroup, 0.11, 0.11, 0.08, -3.09, 2.52, -1.37, bookGoldMat);
  addBlock(roomGroup, 0.11, 0.11, 0.08, -3.09, 2.52, 1.37, bookGoldMat);
  const makeCurtain = (zCenter: number, zFlip: number) => {
    const cg = new THREE.Group();
    cg.position.set(-3.09, 1.74, zCenter);
    addBlock(cg, 0.12, 1.5, 0.24, 0, 0, 0, curtainMat);
    addBlock(cg, 0.14, 1.48, 0.1, 0.02, -0.02, zFlip * 0.1, curtainFoldMat);
    addBlock(cg, 0.14, 0.12, 0.32, 0.02, -0.25, zFlip * 0.04, rugCreamMat);
    roomGroup.add(cg);
  };
  makeCurtain(-1.12, 1);
  makeCurtain(1.12, -1);

  const windowHitGeo = tracker.trackGeometry(new THREE.BoxGeometry(0.45, 1.45, 2.0));
  const hitInvisibleMat = new THREE.MeshBasicMaterial({ visible: false });
  tracker.materials.push(hitInvisibleMat);
  const windowHitBox = new THREE.Mesh(windowHitGeo, hitInvisibleMat);
  windowHitBox.position.set(-3.28, 1.72, 0);
  roomGroup.add(windowHitBox);

  // 3. Outside World
  const outsideGroup = new THREE.Group();
  roomGroup.add(outsideGroup);

  const skyGeo = tracker.trackGeometry(new THREE.PlaneGeometry(11.5, 7.2));
  const skyMaterial = new THREE.MeshBasicMaterial({ color: '#88C8E8' });
  tracker.materials.push(skyMaterial);
  const skyMesh = new THREE.Mesh(skyGeo, skyMaterial);
  skyMesh.rotation.y = Math.PI / 2;
  skyMesh.position.set(-6.4, 2.1, 0);
  skyMesh.visible = false;
  outsideGroup.add(skyMesh);

  const cloudGroups: THREE.Group[] = [];
  const cloudCoords: [number, number, number, number][] = [
    [-3.9, 1.98, -0.45, 0.56],
    [-3.82, 1.56, 0.25, 0.48],
    [-4.02, 2.08, 0.52, 0.52],
  ];
  for (const [cx, cy, cz, sc] of cloudCoords) {
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    cg.scale.setScalar(sc);
    addBlock(cg, 0.25, 0.22, 0.72, 0, 0, 0, cloudMat, false, false);
    addBlock(cg, 0.22, 0.24, 0.42, 0, 0.16, 0.04, cloudMat, false, false);
    outsideGroup.add(cg);
    cloudGroups.push(cg);
  }

  const nightSkyGroup = new THREE.Group();
  const moonGroup = new THREE.Group();
  moonGroup.position.set(-3.92, 2.0, -0.38);
  addBlock(moonGroup, 0.12, 0.32, 0.12, 0, 0, -0.06, moonMat, false, false);
  addBlock(moonGroup, 0.12, 0.1, 0.22, 0, 0.14, 0.04, moonMat, false, false);
  addBlock(moonGroup, 0.12, 0.1, 0.22, 0, -0.14, 0.04, moonMat, false, false);
  nightSkyGroup.add(moonGroup);

  const starMeshes: THREE.Mesh[] = [];
  const starPositions: [number, number, number][] = [
    [-3.96, 2.1, 0.42],
    [-3.88, 1.55, 0.62],
    [-4.0, 1.85, 0.12],
    [-3.92, 1.38, -0.58],
    [-3.96, 2.14, -0.72],
    [-3.88, 1.5, 0.05],
  ];
  for (const [sx, sy, sz] of starPositions) {
    const star = addBlock(nightSkyGroup, 0.07, 0.07, 0.07, sx, sy, sz, starMat, false, false);
    starMeshes.push(star);
  }
  nightSkyGroup.visible = false;
  outsideGroup.add(nightSkyGroup);

  const beamGeo = tracker.trackGeometry(new THREE.PlaneGeometry(2.35, 1.85));
  const windowBeamMaterial = new THREE.MeshBasicMaterial({
    color: '#FFF4C2',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  tracker.materials.push(windowBeamMaterial);
  const windowBeamMesh = new THREE.Mesh(beamGeo, windowBeamMaterial);
  windowBeamMesh.rotation.x = -Math.PI / 2;
  windowBeamMesh.position.set(-1.55, 0.082, 0.12);
  roomGroup.add(windowBeamMesh);

  // 4. Swappable Framed Pixel Rug Variants (stripes / checker / solid / off)
  const rugX = 0.05;
  const rugZ = 0.15;
  const rugRootGroup = new THREE.Group();
  roomGroup.add(rugRootGroup);

  // Tassel fringe shared across all visible rug styles
  for (let i = -2; i <= 2; i++) {
    const fz = rugZ + i * 0.34;
    addBlock(rugRootGroup, 0.12, 0.014, 0.14, rugX - 1.23, 0.047, fz, rugCreamMat, false, true);
    addBlock(rugRootGroup, 0.12, 0.014, 0.14, rugX + 1.23, 0.047, fz, rugCreamMat, false, true);
  }

  const isLivingRoom = !colorOverrides;
  const rugStripesGroup = new THREE.Group();
  addBlock(rugStripesGroup, 2.35, 0.02, 1.85, rugX, 0.05, rugZ, rugBorderMat, false, true);
  addBlock(rugStripesGroup, 2.05, 0.02, 1.55, rugX, 0.06, rugZ, rugCreamMat, false, true);
  addBlock(rugStripesGroup, 1.75, 0.02, 1.25, rugX, 0.07, rugZ, rugCenterMat, false, true);
  if (!isLivingRoom) {
    // Keep member rooms' original rug center weave untouched
    addBlock(rugStripesGroup, 0.14, 0.012, 0.14, rugX - 0.72, 0.08, rugZ - 0.48, rugCreamMat, false, true);
    addBlock(rugStripesGroup, 0.14, 0.012, 0.14, rugX + 0.72, 0.08, rugZ - 0.48, rugCreamMat, false, true);
    addBlock(rugStripesGroup, 0.14, 0.012, 0.14, rugX - 0.72, 0.08, rugZ + 0.48, rugCreamMat, false, true);
    addBlock(rugStripesGroup, 0.14, 0.012, 0.14, rugX + 0.72, 0.08, rugZ + 0.48, rugCreamMat, false, true);
    addBlock(rugStripesGroup, 0.38, 0.012, 0.26, rugX, 0.08, rugZ, rugBorderMat, false, true);
  }
  rugRootGroup.add(rugStripesGroup);

  const rugCheckerGroup = new THREE.Group();
  addBlock(rugCheckerGroup, 2.35, 0.018, 1.85, rugX, 0.049, rugZ, rugBorderMat, false, true);
  for (let cx = 0; cx < 6; cx++) {
    for (let cz = 0; cz < 4; cz++) {
      const mat = (cx + cz) % 2 === 0 ? rugCreamMat : rugCheckerAltMat;
      addBlock(
        rugCheckerGroup,
        0.36,
        0.02,
        0.4,
        rugX - 0.9 + cx * 0.36,
        0.068,
        rugZ - 0.6 + cz * 0.4,
        mat,
        false,
        true,
      );
    }
  }
  rugCheckerGroup.visible = false;
  rugRootGroup.add(rugCheckerGroup);

  const rugSolidGroup = new THREE.Group();
  addBlock(rugSolidGroup, 2.35, 0.022, 1.85, rugX, 0.051, rugZ, rugCreamMat, false, true);
  addBlock(rugSolidGroup, 2.1, 0.02, 1.62, rugX, 0.07, rugZ, rugSolidMat, false, true);
  addBlock(rugSolidGroup, 1.78, 0.01, 0.08, rugX, 0.079, rugZ - 0.64, rugCreamMat, false, true);
  addBlock(rugSolidGroup, 1.78, 0.01, 0.08, rugX, 0.079, rugZ + 0.64, rugCreamMat, false, true);
  rugSolidGroup.visible = false;
  rugRootGroup.add(rugSolidGroup);

  // 5. Cozy Raised Pet Bed with Post Finials & Swappable Pillow Shapes
  const bedGroup = new THREE.Group();
  bedGroup.position.set(-2.12, 0.04, -2.42);
  addBlock(bedGroup, 1.55, 0.18, 1.35, 0, 0.12, 0, trimMat);
  addBlock(bedGroup, 0.16, 0.34, 0.16, -0.7, 0.17, -0.6, slabEarthMat);
  addBlock(bedGroup, 0.16, 0.34, 0.16, 0.7, 0.17, -0.6, slabEarthMat);
  addBlock(bedGroup, 0.16, 0.28, 0.16, -0.7, 0.14, 0.6, slabEarthMat);
  addBlock(bedGroup, 0.16, 0.28, 0.16, 0.7, 0.14, 0.6, slabEarthMat);
  // Corner wooden post finials
  addBlock(bedGroup, 0.2, 0.05, 0.2, -0.7, 0.36, -0.6, baseboardTopMat);
  addBlock(bedGroup, 0.2, 0.05, 0.2, 0.7, 0.36, -0.6, baseboardTopMat);
  addBlock(bedGroup, 0.2, 0.05, 0.2, -0.7, 0.3, 0.6, baseboardTopMat);
  addBlock(bedGroup, 0.2, 0.05, 0.2, 0.7, 0.3, 0.6, baseboardTopMat);

  const bedCushionGroup = new THREE.Group();
  bedCushionGroup.position.set(0, 0.18, 0);
  addBlock(bedCushionGroup, 1.34, 0.12, 1.14, 0, 0.06, 0, blanketMat);
  // Stepped stitched blanket fold along bed front edge
  addBlock(bedCushionGroup, 0.28, 0.04, 1.16, 0.48, 0.12, 0, bolsterAccentMat);

  // Pillow style 1: Classic wide single pillow with seam stripe
  const pillowClassicGroup = new THREE.Group();
  addBlock(pillowClassicGroup, 0.42, 0.12, 0.92, -0.4, 0.13, 0, pillowMat);
  addBlock(pillowClassicGroup, 0.06, 0.03, 0.76, -0.4, 0.195, 0, bolsterAccentMat);
  bedCushionGroup.add(pillowClassicGroup);

  // Pillow style 2: Bolster roll + cozy side trim
  const pillowBolsterGroup = new THREE.Group();
  addBlock(pillowBolsterGroup, 0.34, 0.14, 0.96, -0.42, 0.14, 0, pillowMat);
  addBlock(pillowBolsterGroup, 0.24, 0.06, 1.0, -0.42, 0.21, 0, bolsterAccentMat);
  addBlock(pillowBolsterGroup, 0.92, 0.06, 0.16, 0.06, 0.12, -0.48, bolsterAccentMat);
  pillowBolsterGroup.visible = false;
  bedCushionGroup.add(pillowBolsterGroup);

  // Pillow style 3: Sunny stepped cloud pillow
  const pillowSunnyGroup = new THREE.Group();
  addBlock(pillowSunnyGroup, 0.46, 0.11, 0.88, -0.38, 0.125, 0, pillowMat);
  addBlock(pillowSunnyGroup, 0.32, 0.08, 0.62, -0.38, 0.19, 0, pillowMat);
  addBlock(pillowSunnyGroup, 0.14, 0.04, 1.12, 0.42, 0.12, 0, bolsterAccentMat);
  pillowSunnyGroup.visible = false;
  bedCushionGroup.add(pillowSunnyGroup);

  // Pillow style 4: Berry twin plush pillows
  const pillowTwinGroup = new THREE.Group();
  addBlock(pillowTwinGroup, 0.38, 0.13, 0.44, -0.41, 0.135, -0.26, pillowMat);
  addBlock(pillowTwinGroup, 0.38, 0.13, 0.44, -0.41, 0.135, 0.26, pillowMat);
  addBlock(pillowTwinGroup, 0.8, 0.04, 1.08, 0.12, 0.12, 0, bolsterAccentMat);
  pillowTwinGroup.visible = false;
  bedCushionGroup.add(pillowTwinGroup);

  bedGroup.add(bedCushionGroup);
  bedGroup.visible = !isLivingRoom;
  roomGroup.add(bedGroup);

  // 6. Side Table (with Drawer + Knob) + Clickable Voxel Lamp
  const lampTableGroup = new THREE.Group();
  lampTableGroup.position.set(isLivingRoom ? -1.06 : -0.82, 0.04, -2.76);
  addBlock(lampTableGroup, 0.62, 0.08, 0.56, 0, 0.52, 0, tableMat);
  addBlock(lampTableGroup, 0.54, 0.12, 0.48, 0, 0.42, 0, slabMidMat);
  addBlock(lampTableGroup, 0.42, 0.08, 0.04, 0, 0.42, 0.25, baseboardTopMat);
  addBlock(lampTableGroup, 0.08, 0.04, 0.04, 0, 0.42, 0.28, bookGoldMat);
  addBlock(lampTableGroup, 0.1, 0.5, 0.1, -0.22, 0.25, -0.18, slabEarthMat);
  addBlock(lampTableGroup, 0.1, 0.5, 0.1, 0.22, 0.25, -0.18, slabEarthMat);
  addBlock(lampTableGroup, 0.1, 0.5, 0.1, -0.22, 0.25, 0.18, slabEarthMat);
  addBlock(lampTableGroup, 0.1, 0.5, 0.1, 0.22, 0.25, 0.18, slabEarthMat);
  addBlock(lampTableGroup, 0.28, 0.06, 0.28, 0, 0.59, 0, lampBaseMat);
  addBlock(lampTableGroup, 0.18, 0.04, 0.18, 0, 0.63, 0, bookGoldMat);
  addBlock(lampTableGroup, 0.08, 0.22, 0.08, 0, 0.72, 0, lampBaseMat);
  addBlock(lampTableGroup, 0.12, 0.12, 0.12, 0, 0.84, 0, lampBulbMat, false, false);
  addBlock(lampTableGroup, 0.36, 0.24, 0.36, 0, 0.93, 0, lampShadeMat, true, false);
  addBlock(lampTableGroup, 0.26, 0.04, 0.26, 0, 1.06, 0, lampShadeMat, true, false);
  addBlock(lampTableGroup, 0.08, 0.05, 0.08, 0, 1.1, 0, bookGoldMat, false, false);

  const lampLight = new THREE.PointLight('#FFBD66', 0, 5.8, 1.6);
  lampLight.position.set(0, 0.98, 0.24);
  lampTableGroup.add(lampLight);

  const lampHitBox = new THREE.Mesh(
    tracker.trackGeometry(new THREE.BoxGeometry(0.68, 1.15, 0.65)),
    hitInvisibleMat,
  );
  lampHitBox.position.set(0, 0.62, 0);
  lampTableGroup.add(lampHitBox);
  roomGroup.add(lampTableGroup);

  // 7. Tall 3x3 Keepsake Display Shelf (personal rooms only — never in Hall / Living Room)
  const displayShelf = !isLivingRoom
    ? buildRoomDisplayShelf({
        roomGroup,
        tracker,
        unitBox,
        pxTex,
        hitInvisibleMat,
      })
    : null;

  const posterGroup = new THREE.Group();
  posterGroup.position.set(0.62, 1.98, -3.14);
  addBlock(posterGroup, 1.12, 0.86, 0.08, 0, 0, 0, trimMat);
  // Frame corner accents
  addBlock(posterGroup, 0.1, 0.1, 0.09, -0.5, 0.37, 0.01, baseboardTopMat, false, false);
  addBlock(posterGroup, 0.1, 0.1, 0.09, 0.5, 0.37, 0.01, baseboardTopMat, false, false);
  addBlock(posterGroup, 0.1, 0.1, 0.09, -0.5, -0.37, 0.01, baseboardTopMat, false, false);
  addBlock(posterGroup, 0.1, 0.1, 0.09, 0.5, -0.37, 0.01, baseboardTopMat, false, false);
  addBlock(posterGroup, 0.94, 0.68, 0.06, 0, 0, 0.02, rugCreamMat, false, true);

  // Poster Art 1: Mountain (with snow cap & sunlit peak)
  const posterMountainGroup = new THREE.Group();
  addBlock(posterMountainGroup, 0.84, 0.36, 0.03, 0, 0.1, 0.04, waterSurfaceMat, false, false);
  addBlock(posterMountainGroup, 0.18, 0.18, 0.03, 0.22, 0.14, 0.05, bookGoldMat, false, false);
  addBlock(posterMountainGroup, 0.84, 0.24, 0.03, 0, -0.16, 0.04, leafLightMat, false, false);
  addBlock(posterMountainGroup, 0.34, 0.2, 0.03, -0.16, -0.02, 0.05, leafDarkMat, false, false);
  addBlock(posterMountainGroup, 0.14, 0.08, 0.03, -0.16, 0.05, 0.06, rugCreamMat, false, false);
  posterGroup.add(posterMountainGroup);

  // Poster Art 2: Sunset
  const posterSunsetGroup = new THREE.Group();
  addBlock(posterSunsetGroup, 0.84, 0.26, 0.03, 0, 0.16, 0.04, posterSunsetSkyMat, false, false);
  addBlock(posterSunsetGroup, 0.84, 0.2, 0.03, 0, -0.04, 0.04, posterSunsetBandMat, false, false);
  addBlock(posterSunsetGroup, 0.22, 0.22, 0.03, 0, 0.04, 0.05, bookGoldMat, false, false);
  addBlock(posterSunsetGroup, 0.84, 0.18, 0.03, 0, -0.2, 0.04, posterSilhouetteMat, false, false);
  addBlock(posterSunsetGroup, 0.32, 0.04, 0.03, 0, -0.17, 0.055, bookGoldMat, false, false);
  posterSunsetGroup.visible = false;
  posterGroup.add(posterSunsetGroup);

  // Poster Art 3: Pixel Paw Print
  const posterPawGroup = new THREE.Group();
  addBlock(posterPawGroup, 0.84, 0.58, 0.03, 0, 0, 0.04, rugCreamMat, false, false);
  addBlock(posterPawGroup, 0.26, 0.18, 0.03, 0, -0.09, 0.05, bookRedMat, false, false);
  addBlock(posterPawGroup, 0.1, 0.1, 0.03, -0.19, 0.04, 0.05, bookRedMat, false, false);
  addBlock(posterPawGroup, 0.1, 0.12, 0.03, -0.06, 0.13, 0.05, bookRedMat, false, false);
  addBlock(posterPawGroup, 0.1, 0.12, 0.03, 0.06, 0.13, 0.05, bookRedMat, false, false);
  addBlock(posterPawGroup, 0.1, 0.1, 0.03, 0.19, 0.04, 0.05, bookRedMat, false, false);
  posterPawGroup.visible = false;
  posterGroup.add(posterPawGroup);

  // Poster Art 4: Starry Night
  const posterNightGroup = new THREE.Group();
  addBlock(posterNightGroup, 0.84, 0.58, 0.03, 0, 0, 0.04, posterNightSkyMat, false, false);
  addBlock(posterNightGroup, 0.16, 0.2, 0.03, -0.18, 0.1, 0.05, bookGoldMat, false, false);
  addBlock(posterNightGroup, 0.07, 0.07, 0.03, 0.14, 0.14, 0.05, rugCreamMat, false, false);
  addBlock(posterNightGroup, 0.07, 0.07, 0.03, 0.26, -0.02, 0.05, bookGoldMat, false, false);
  addBlock(posterNightGroup, 0.07, 0.07, 0.03, 0.02, -0.12, 0.05, rugCreamMat, false, false);
  posterNightGroup.visible = false;
  posterGroup.add(posterNightGroup);

  // Hidden in Living Room (TV wall) and personal rooms (occupied by the tall display shelf)
  posterGroup.visible = false;
  roomGroup.add(posterGroup);

  // 8. Interactive Potted Plant with Swappable Foliage (leafy / cactus / fern / off)
  const plantGroup = new THREE.Group();
  if (isLivingRoom) {
    // Tucked in the front-left reading corner so the red rotary phone stays 100% clear
    plantGroup.position.set(-2.64, 0.04, 2.54);
  } else {
    // Frames the back-right corner beside the tall 3x3 display shelf
    plantGroup.position.set(2.46, 0.04, -2.5);
  }
  addBlock(plantGroup, 0.56, 0.46, 0.56, 0, 0.23, 0, potMat);
  addBlock(plantGroup, 0.62, 0.1, 0.62, 0, 0.44, 0, potMat);
  addBlock(plantGroup, 0.46, 0.06, 0.46, 0, 0.48, 0, soilMat);
  // Decorative pebble specks in pot soil
  addBlock(plantGroup, 0.07, 0.04, 0.07, -0.14, 0.51, 0.14, slabMidMat);
  addBlock(plantGroup, 0.06, 0.04, 0.06, 0.15, 0.51, -0.12, slabRimMat);

  const plantLeavesGroup = new THREE.Group();
  plantLeavesGroup.position.set(0, 0.5, 0);

  const plantLeafyGroup = new THREE.Group();
  addBlock(plantLeafyGroup, 0.14, 0.46, 0.14, 0, 0.22, 0, leafDarkMat);
  addBlock(plantLeafyGroup, 0.44, 0.14, 0.18, 0.14, 0.34, 0, leafLightMat);
  addBlock(plantLeafyGroup, 0.18, 0.04, 0.06, 0.2, 0.42, 0, cactusMat);
  addBlock(plantLeafyGroup, 0.44, 0.14, 0.18, -0.14, 0.26, 0.08, leafDarkMat);
  addBlock(plantLeafyGroup, 0.18, 0.14, 0.44, 0, 0.42, -0.12, leafLightMat);
  addBlock(plantLeafyGroup, 0.24, 0.12, 0.24, 0, 0.48, 0.1, leafDarkMat);
  addBlock(plantLeafyGroup, 0.12, 0.07, 0.12, 0.04, 0.57, 0.04, leafLightMat);
  plantLeavesGroup.add(plantLeafyGroup);

  const plantCactusGroup = new THREE.Group();
  addBlock(plantCactusGroup, 0.2, 0.64, 0.2, 0, 0.32, 0, cactusMat);
  addBlock(plantCactusGroup, 0.06, 0.52, 0.22, 0, 0.32, 0, leafDarkMat);
  addBlock(plantCactusGroup, 0.14, 0.1, 0.14, -0.16, 0.26, 0, leafDarkMat);
  addBlock(plantCactusGroup, 0.11, 0.22, 0.11, -0.2, 0.38, 0, cactusMat);
  addBlock(plantCactusGroup, 0.14, 0.1, 0.14, 0.16, 0.34, 0, leafDarkMat);
  addBlock(plantCactusGroup, 0.11, 0.2, 0.11, 0.2, 0.46, 0, cactusMat);
  addBlock(plantCactusGroup, 0.12, 0.08, 0.12, 0, 0.67, 0, bookGoldMat);
  addBlock(plantCactusGroup, 0.06, 0.05, 0.06, 0, 0.72, 0, rugCreamMat);
  plantCactusGroup.visible = false;
  plantLeavesGroup.add(plantCactusGroup);

  const plantFernGroup = new THREE.Group();
  addBlock(plantFernGroup, 0.18, 0.22, 0.18, 0, 0.11, 0, leafDarkMat);
  addBlock(plantFernGroup, 0.56, 0.09, 0.14, 0, 0.22, 0, fernMat);
  addBlock(plantFernGroup, 0.14, 0.09, 0.56, 0, 0.24, 0, leafLightMat);
  addBlock(plantFernGroup, 0.42, 0.09, 0.14, 0, 0.34, 0, leafLightMat);
  addBlock(plantFernGroup, 0.14, 0.09, 0.42, 0, 0.36, 0, fernMat);
  addBlock(plantFernGroup, 0.18, 0.12, 0.18, 0, 0.44, 0, leafLightMat);
  addBlock(plantFernGroup, 0.08, 0.08, 0.08, 0, 0.53, 0, cactusMat);
  plantFernGroup.visible = false;
  plantLeavesGroup.add(plantFernGroup);

  plantGroup.add(plantLeavesGroup);

  const plantHitBox = new THREE.Mesh(
    tracker.trackGeometry(new THREE.BoxGeometry(0.82, 1.15, 0.82)),
    hitInvisibleMat,
  );
  plantHitBox.position.set(0, 0.56, 0);
  plantGroup.add(plantHitBox);
  roomGroup.add(plantGroup);

  // 9. Food Bowl, Water Bowl & Pet Corner Items (Living Room only — tucked neatly in front-right nook)
  const petMatGroup = new THREE.Group();
  petMatGroup.position.set(2.36, 0.04, 1.88);
  addBlock(petMatGroup, 1.48, 0.012, 0.88, 0, 0.006, 0, rugCreamMat, false, true);
  addBlock(petMatGroup, 1.32, 0.014, 0.72, 0, 0.008, 0, rugCenterMat, false, true);
  petMatGroup.visible = isLivingRoom;
  roomGroup.add(petMatGroup);

  const bowlGroup = new THREE.Group();
  bowlGroup.position.set(2.04, 0.052, 1.88);
  bowlGroup.scale.setScalar(0.76);
  addBlock(bowlGroup, 0.74, 0.18, 0.74, 0, 0.09, 0, bowlMat);
  addBlock(bowlGroup, 0.78, 0.05, 0.78, 0, 0.03, 0, bowlMat);
  addBlock(bowlGroup, 0.14, 0.06, 0.04, 0, 0.09, 0.38, rugCreamMat, false, false);
  addBlock(bowlGroup, 0.56, 0.05, 0.56, 0, 0.17, 0, bowlInsideMat);
  // Subtle base kibble layer inside the food bowl
  addBlock(bowlGroup, 0.44, 0.03, 0.44, 0, 0.19, 0, slabMidMat, false, true);
  const treatGroup = new THREE.Group();
  addBlock(treatGroup, 0.14, 0.12, 0.14, -0.1, 0.21, -0.06, treatMat);
  addBlock(treatGroup, 0.16, 0.14, 0.16, 0.06, 0.22, 0.04, treatMat);
  addBlock(treatGroup, 0.13, 0.11, 0.13, -0.04, 0.21, 0.11, treatMat);
  addBlock(treatGroup, 0.14, 0.12, 0.14, 0.11, 0.21, -0.09, treatMat);
  addBlock(treatGroup, 0.12, 0.1, 0.12, 0.0, 0.27, 0.0, treatMat);
  treatGroup.visible = false;
  bowlGroup.add(treatGroup);
  bowlGroup.visible = isLivingRoom;
  roomGroup.add(bowlGroup);

  const waterBowlGroup = new THREE.Group();
  waterBowlGroup.position.set(2.72, 0.052, 1.88);
  waterBowlGroup.scale.setScalar(0.8);
  addBlock(waterBowlGroup, 0.56, 0.16, 0.56, 0, 0.08, 0, waterBowlMat);
  addBlock(waterBowlGroup, 0.6, 0.04, 0.6, 0, 0.025, 0, waterBowlMat);
  addBlock(waterBowlGroup, 0.42, 0.05, 0.42, 0, 0.145, 0, waterSurfaceMat, false, true);
  addBlock(waterBowlGroup, 0.14, 0.02, 0.07, -0.09, 0.172, -0.09, rugCreamMat, false, false);
  addBlock(waterBowlGroup, 0.06, 0.02, 0.06, 0.1, 0.172, 0.06, rugCreamMat, false, false);
  waterBowlGroup.visible = isLivingRoom;
  roomGroup.add(waterBowlGroup);

  // Pet items beside the bowls in Living Room: toy basket (ball + plush + bone), treat jar, and floor chew bone
  const petItemsGroup = new THREE.Group();
  petItemsGroup.visible = isLivingRoom;

  // Low wooden pet toy crate with tennis ball, plush toy & bone peeking out
  const toyBasketGroup = new THREE.Group();
  toyBasketGroup.position.set(2.72, 0.04, 2.72);
  addBlock(toyBasketGroup, 0.56, 0.04, 0.48, 0, 0.02, 0, slabEarthMat);
  addBlock(toyBasketGroup, 0.56, 0.24, 0.05, 0, 0.14, -0.215, tableMat);
  addBlock(toyBasketGroup, 0.56, 0.24, 0.05, 0, 0.14, 0.215, tableMat);
  addBlock(toyBasketGroup, 0.05, 0.24, 0.48, -0.255, 0.14, 0, trimMat);
  addBlock(toyBasketGroup, 0.05, 0.24, 0.48, 0.255, 0.14, 0, trimMat);
  addBlock(toyBasketGroup, 0.46, 0.04, 0.38, 0, 0.06, 0, blanketMat, false, true);
  // Tennis ball inside crate
  addBlock(toyBasketGroup, 0.15, 0.15, 0.15, -0.11, 0.22, 0.04, leafLightMat);
  addBlock(toyBasketGroup, 0.16, 0.035, 0.16, -0.11, 0.22, 0.04, rugCreamMat, false, false);
  // Small red squeaky ball / plush cube inside crate
  addBlock(toyBasketGroup, 0.14, 0.18, 0.14, 0.11, 0.24, -0.04, bookRedMat);
  addBlock(toyBasketGroup, 0.05, 0.06, 0.05, 0.07, 0.34, -0.04, bookRedMat);
  addBlock(toyBasketGroup, 0.05, 0.06, 0.05, 0.15, 0.34, -0.04, bookRedMat);
  // Chew bone leaning across crate rim
  addBlock(toyBasketGroup, 0.22, 0.06, 0.06, 0.02, 0.27, 0.14, rugCreamMat);
  addBlock(toyBasketGroup, 0.06, 0.09, 0.09, -0.09, 0.27, 0.14, rugCreamMat);
  addBlock(toyBasketGroup, 0.06, 0.09, 0.09, 0.13, 0.27, 0.14, rugCreamMat);
  petItemsGroup.add(toyBasketGroup);

  // Ceramic treat jar with wooden lid tucked next to the toy crate
  const treatJarGroup = new THREE.Group();
  treatJarGroup.position.set(2.14, 0.04, 2.74);
  addBlock(treatJarGroup, 0.28, 0.34, 0.28, 0, 0.17, 0, rugCreamMat);
  addBlock(treatJarGroup, 0.3, 0.05, 0.3, 0, 0.36, 0, baseboardTopMat);
  addBlock(treatJarGroup, 0.1, 0.05, 0.1, 0, 0.41, 0, trimMat);
  addBlock(treatJarGroup, 0.14, 0.06, 0.03, 0, 0.18, 0.145, bookGoldMat, false, false);
  petItemsGroup.add(treatJarGroup);

  // Chew bone resting neatly in front of the pet mat
  const floorBoneGroup = new THREE.Group();
  floorBoneGroup.position.set(2.06, 0.052, 1.3);
  floorBoneGroup.rotation.y = 0.38;
  addBlock(floorBoneGroup, 0.22, 0.05, 0.06, 0, 0.035, 0, rugCreamMat);
  addBlock(floorBoneGroup, 0.06, 0.07, 0.09, -0.11, 0.035, 0, rugCreamMat);
  addBlock(floorBoneGroup, 0.06, 0.07, 0.09, 0.11, 0.035, 0, rugCreamMat);
  petItemsGroup.add(floorBoneGroup);

  roomGroup.add(petItemsGroup);

  // Cozy low 2-tier window bench / shelf placed flush under the window (member rooms only)
  const cornerShelfGroup = new THREE.Group();
  cornerShelfGroup.position.set(-2.84, 0.04, 0.0);
  cornerShelfGroup.rotation.y = Math.PI / 2;
  for (const sx of [-0.58, 0.58]) {
    for (const sz of [-0.18, 0.18]) {
      addBlock(cornerShelfGroup, 0.055, 0.42, 0.055, sx, 0.21, sz, slabEarthMat);
    }
  }
  addBlock(cornerShelfGroup, 1.24, 0.04, 0.44, 0, 0.08, 0, tableMat);
  addBlock(cornerShelfGroup, 1.24, 0.04, 0.44, 0, 0.26, 0, tableMat);
  addBlock(cornerShelfGroup, 1.28, 0.045, 0.46, 0, 0.42, 0, baseboardTopMat);
  // Lower tier: folded woven basket & horizontal hardcover books
  addBlock(cornerShelfGroup, 0.42, 0.13, 0.3, -0.32, 0.165, 0, rugCreamMat);
  addBlock(cornerShelfGroup, 0.44, 0.028, 0.32, -0.32, 0.225, 0, trimMat, false, true);
  addBlock(cornerShelfGroup, 0.36, 0.055, 0.24, 0.28, 0.13, 0, bookBlueMat);
  addBlock(cornerShelfGroup, 0.32, 0.05, 0.22, 0.28, 0.182, 0, bookRedMat);
  // Top tier: neatly stacked books, small ceramic jar & mini succulent
  addBlock(cornerShelfGroup, 0.34, 0.055, 0.24, -0.32, 0.47, 0, bookGoldMat);
  addBlock(cornerShelfGroup, 0.28, 0.048, 0.2, -0.32, 0.522, 0, rugCreamMat);
  addBlock(cornerShelfGroup, 0.14, 0.12, 0.14, 0.12, 0.5, 0, potMat);
  addBlock(cornerShelfGroup, 0.1, 0.085, 0.1, 0.12, 0.59, 0, leafLightMat);
  addBlock(cornerShelfGroup, 0.13, 0.16, 0.13, 0.38, 0.52, -0.02, rugCreamMat);
  addBlock(cornerShelfGroup, 0.14, 0.025, 0.14, 0.38, 0.605, -0.02, trimMat, false, true);
  cornerShelfGroup.visible = !isLivingRoom;
  roomGroup.add(cornerShelfGroup);

  // 10. Personal-room study desk, chair & open voxel laptop (toggled visible when member works on laptop)
  let studyDeskGroup: THREE.Group | null = null;
  if (!isLivingRoom) {
    studyDeskGroup = new THREE.Group();
    studyDeskGroup.visible = false;

    const chairCushionMat = tracker.makeMat('#4D7A7C', { roughness: 0.92, map: pxTex.wovenFabric });
    const laptopShellMat = tracker.makeMat('#6E7785', { roughness: 0.45 });
    const laptopDarkMat = tracker.makeMat('#252830', { roughness: 0.7 });
    const laptopScreenMat = tracker.makeMat('#A8DCFF', {
      roughness: 0.35,
      emissive: '#6EB8F5',
      emissiveIntensity: 0.65,
    });
    const codeLineMat = tracker.makeMat('#F4B41B', {
      roughness: 0.4,
      emissive: '#F4B41B',
      emissiveIntensity: 0.5,
    });

    // Study chair positioned at (-1.94, 0.04, 1.56), facing +X (yaw = 1.48)
    const studyChair = new THREE.Group();
    studyChair.position.set(-1.94, 0.04, 1.56);
    studyChair.rotation.y = 1.48;
    for (const lx of [-0.21, 0.21]) {
      for (const lz of [-0.19, 0.19]) {
        addBlock(studyChair, 0.06, 0.26, 0.06, lx, 0.13, lz, slabEarthMat);
      }
    }
    addBlock(studyChair, 0.52, 0.05, 0.46, 0, 0.275, 0, tableMat);
    addBlock(studyChair, 0.48, 0.11, 0.44, 0, 0.355, 0.02, chairCushionMat);
    addBlock(studyChair, 0.5, 0.44, 0.06, 0, 0.56, -0.22, slabEarthMat);
    addBlock(studyChair, 0.44, 0.34, 0.07, 0, 0.58, -0.17, chairCushionMat);
    studyDeskGroup.add(studyChair);

    // Compact wooden study desk 0.56m in front of chair
    const studyDesk = new THREE.Group();
    studyDesk.position.set(-1.38, 0.04, 1.61);
    studyDesk.rotation.y = 1.48;
    for (const lx of [-0.38, 0.38]) {
      for (const lz of [-0.18, 0.18]) {
        addBlock(studyDesk, 0.065, 0.56, 0.065, lx, 0.28, lz, slabEarthMat);
      }
    }
    addBlock(studyDesk, 0.88, 0.05, 0.48, 0, 0.58, 0, tableMat);
    addBlock(studyDesk, 0.72, 0.1, 0.4, 0, 0.5, 0, slabMidMat);
    addBlock(studyDesk, 0.1, 0.035, 0.04, 0, 0.5, -0.21, bookGoldMat);

    // Open Voxel Laptop angled toward seated member (-Z side of desk)
    const laptopGroup = new THREE.Group();
    laptopGroup.position.set(-0.02, 0.605, -0.06);
    // Base chassis & dark keyboard deck
    addBlock(laptopGroup, 0.36, 0.024, 0.25, 0, 0.012, 0, laptopShellMat);
    addBlock(laptopGroup, 0.31, 0.008, 0.13, 0, 0.027, 0.01, laptopDarkMat, false, false);
    addBlock(laptopGroup, 0.11, 0.006, 0.07, 0, 0.026, -0.08, slabMidMat, false, false);
    // Hinged lid tilted back (+Z edge of base, facing -Z character)
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.022, 0.12);
    lidPivot.rotation.x = 0.26;
    addBlock(lidPivot, 0.36, 0.24, 0.022, 0, 0.12, 0, laptopShellMat);
    addBlock(lidPivot, 0.32, 0.2, 0.01, 0, 0.12, -0.011, laptopDarkMat, false, false);
    addBlock(lidPivot, 0.29, 0.17, 0.008, 0, 0.12, -0.014, laptopScreenMat, false, false);
    addBlock(lidPivot, 0.18, 0.022, 0.006, -0.03, 0.145, -0.018, codeLineMat, false, false);
    addBlock(lidPivot, 0.14, 0.022, 0.006, -0.05, 0.105, -0.018, rugCreamMat, false, false);
    // Subtle pixel emblem on outside lid so camera views read clearly
    addBlock(lidPivot, 0.05, 0.05, 0.008, 0, 0.12, 0.013, rugCreamMat, false, false);
    laptopGroup.add(lidPivot);
    studyDesk.add(laptopGroup);

    // Small ceramic mug on desk corner
    const deskMug = new THREE.Group();
    deskMug.position.set(0.31, 0.605, -0.05);
    addBlock(deskMug, 0.09, 0.1, 0.09, 0, 0.05, 0, rugCreamMat);
    addBlock(deskMug, 0.07, 0.015, 0.07, 0, 0.102, 0, slabEarthMat, false, false);
    studyDesk.add(deskMug);

    studyDeskGroup.add(studyDesk);
    roomGroup.add(studyDeskGroup);
  }

  const livingDetails = isLivingRoom
    ? buildLivingRoomDetails({
        roomGroup,
        outsideGroup,
        lampTableGroup,
        plantGroup,
        tracker,
        unitBox,
        pxTex,
        curtainMat,
        curtainFoldMat,
        sofaMainMat: blanketMat,
        sofaPillowMat: pillowMat,
        sofaAccentMat: bolsterAccentMat,
      })
    : null;

  const applyDecorAndHouse = (decor: DecorCustomization, house: HouseCustomization) => {
    // Walls & Curtains (member rooms override only wall and rug colors)
    const wp = WALL_PALETTES[colorOverrides ? 'cream' : house.walls];
    wallMat.color.set(colorOverrides ? colorOverrides.wall : wp.wall);
    wallCapMat.color.set(colorOverrides ? colorOverrides.wallCap : wp.cap);
    curtainMat.color.set(wp.curtain);
    curtainFoldMat.color.set(wp.curtainFold);

    // Floor Tiles
    const fp = FLOOR_PALETTES[house.floor];
    floorMats[0].color.set(fp[0]);
    floorMats[1].color.set(fp[1]);
    floorMats[2].color.set(fp[2]);
    floorMats[3].color.set(fp[3]);

    for (const tile of floorTiles) {
      let slot = 0;
      if (house.floor === 'wood') {
        slot = (tile.col + Math.floor((tile.row + (tile.col % 2) * 2) / 4)) % 3;
      } else if (house.floor === 'checker') {
        slot = (tile.col + tile.row) % 2;
      } else if (house.floor === 'stone') {
        slot = (tile.col * 7 + tile.row * 13) % 4;
      } else {
        // Tatami woven 2x1 mats with moss border accents
        const isSeam = tile.col % 3 === 0 || tile.row % 4 === 0;
        slot = isSeam ? 2 : (Math.floor(tile.col / 3) + Math.floor(tile.row / 4)) % 2 === 0 ? 0 : 1;
      }
      tile.mesh.material = floorMats[slot];
    }

    // Bed color & cushion shape
    const bp = BED_PALETTES[decor.bed];
    blanketMat.color.set(bp.blanket);
    pillowMat.color.set(bp.pillow);
    bolsterAccentMat.color.set(bp.bolsterAccent);
    pillowClassicGroup.visible = decor.bed === 'classic';
    pillowBolsterGroup.visible = decor.bed === 'mint';
    pillowSunnyGroup.visible = decor.bed === 'sunny';
    pillowTwinGroup.visible = decor.bed === 'berry';

    // Rug pattern / visibility & optional member color override
    if (colorOverrides) {
      rugBorderMat.color.set(colorOverrides.rugBorder);
      rugCenterMat.color.set(colorOverrides.rugCenter);
      rugSolidMat.color.set(colorOverrides.rugSolid);
      rugCheckerAltMat.color.set(colorOverrides.rugCheckerAlt);
    } else {
      rugBorderMat.color.set('#B93524');
      rugCenterMat.color.set('#D88B68');
      rugSolidMat.color.set('#689A78');
      rugCheckerAltMat.color.set('#3D6B8E');
    }
    rugRootGroup.visible = decor.rug !== 'off';
    rugStripesGroup.visible = decor.rug === 'stripes';
    rugCheckerGroup.visible = decor.rug === 'checker';
    rugSolidGroup.visible = decor.rug === 'solid';

    // Lamp shade palette
    const lp = LAMP_SHADE_PALETTES[decor.lamp];
    lampShadeMat.color.set(lp.color);
    lampShadeMat.emissive.set(lp.emissive);

    // Plant type / visibility
    plantGroup.visible = decor.plant !== 'off';
    plantLeafyGroup.visible = decor.plant === 'leafy';
    plantCactusGroup.visible = decor.plant === 'cactus';
    plantFernGroup.visible = decor.plant === 'fern';

    // Poster artwork (hide paw print pet motif in all rooms)
    posterMountainGroup.visible = decor.poster === 'mountain' || decor.poster === 'paw';
    posterSunsetGroup.visible = decor.poster === 'sunset';
    posterPawGroup.visible = false;
    posterNightGroup.visible = decor.poster === 'night';

    // Bowls palette
    const bowlP = BOWL_PALETTES[decor.bowl];
    bowlMat.color.set(bowlP.food);
    waterBowlMat.color.set(bowlP.water);
  };

  return {
    roomGroup,
    floorCollider,
    skyMesh,
    skyMaterial,
    windowBeamMesh,
    windowBeamMaterial,
    treatGroup,
    bedCushionGroup,
    plantGroup,
    plantLeavesGroup,
    lampShadeMaterial: lampShadeMat,
    lampBulbMaterial: lampBulbMat,
    lampLight,
    cloudGroups,
    nightSkyGroup,
    starMeshes,
    lampHitBox,
    plantHitBox,
    windowHitBox,
    phoneHitBox: livingDetails?.phoneHitBox,
    tvHitBox: livingDetails?.tvHitBox,
    radioHitBox: livingDetails?.radioHitBox,
    wallArtHitBox: livingDetails?.wallArtHitBox,
    shelfHitBox: displayShelf?.shelfHitBox,
    shelfSlots: displayShelf?.slots,
    setShelfPlacementHighlight: displayShelf?.setPlacementHighlight,
    bedSpot: new THREE.Vector3(-2.02, 0.34, -2.32),
    bowlSpot: new THREE.Vector3(1.55, 0.04, 1.86),
    windowSpot: new THREE.Vector3(-2.12, 0.04, 0.0),
    rugSpot: new THREE.Vector3(0.05, 0.08, 0.15),
    setStudyDeskVisible: studyDeskGroup
      ? (visible: boolean) => {
          studyDeskGroup.visible = visible;
        }
      : undefined,
    applyDecorAndHouse,
    setTvSlideshow: livingDetails?.setTvSlideshow,
    disposeTvSlideshow: livingDetails?.disposeTvSlideshow,
    updateDetails: livingDetails?.update,
  };
}
