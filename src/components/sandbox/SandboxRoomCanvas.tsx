import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  HabitActionType,
  HabitPeriod,
  PetHabitHistory,
} from '../../services/storage';
import {
  DEFAULT_CUSTOMIZATION,
  PetSandboxCustomization,
} from '../../types/customization';
import { HumanAppearanceTraits, RoomColorOverrides } from '../../types/family';
import { PlacedRoomItem } from '../../types/itemCapture';
import { EnergyStyle, IdleHabit, SandboxActionId, SocialStyle } from '../../types/pet';
import {
  evaluateInstinct,
  evaluateRoomReaction,
  MicroHabitId,
  RoomGazeTarget,
  RoomReaction,
} from '../../utils/localInstinctEngine';
import { DogSoundType, retroAudio } from '../../utils/retroAudio';
import { buildVoxelHuman, VoxelHumanRefs } from './voxel/voxelHumanBuilder';
import { buildVoxelItemMesh } from './voxel/voxelItemBuilder';
import { buildModelGroup } from './voxel/voxelModelBuilder';
import { clampDeltaTime, normalizeAngle, shortestAngleDiff } from './voxel/voxelMath';
import { createVoxelResourceTracker } from './voxel/voxelMaterials';
import { createVoxelEffects } from './voxel/voxelParticles';
import { buildVoxelPet } from './voxel/voxelPetBuilder';
import { clampToOpenFloor, getFloorHeightAt } from './voxel/voxelRoomBounds';
import { buildVoxelRoom } from './voxel/voxelRoomBuilder';

export type QuirkId = 'head_tilt' | 'happy_spin' | 'tail_wag' | 'quick_bounce';
export type WeatherMode = 'clear' | 'rain' | 'night';

export interface SandboxBehaviorConfig {
  energyStyle: EnergyStyle;
  socialStyle: SocialStyle;
  idleHabit: IdleHabit;
  signatureQuirks: QuirkId[];
}

export interface SandboxActionEvent {
  type: Exclude<SandboxActionId, 'sleep'>;
  nonce: number;
}

export interface SoundTestEvent {
  type: DogSoundType;
  nonce: number;
}

interface SandboxRoomCanvasProps {
  roomKey?: string;
  showPet?: boolean;
  roomColorOverrides?: RoomColorOverrides;
  memberAvatarTraits?: HumanAppearanceTraits | null;
  avatarFocus?: boolean;
  behavior: SandboxBehaviorConfig;
  customization?: PetSandboxCustomization;
  habitHistory?: PetHabitHistory | null;
  sleepLightsOff: boolean;
  actionEvent: SandboxActionEvent | null;
  soundTestEvent?: SoundTestEvent | null;
  resetViewNonce?: number;
  onStatusChange?: (status: string) => void;
  onWeatherChange?: (weather: WeatherMode) => void;
  onActiveActionChange?: (active: { walk: boolean; bath: boolean }) => void;
  onToggleLampFromRoom?: () => void;
  onCycleWeatherFromRoom?: () => void;
  onHabitEvent?: (
    action: HabitActionType,
    period: HabitPeriod,
    weather: WeatherMode,
    lampOn: boolean,
  ) => void;
  placedItems?: PlacedRoomItem[];
  placementActive?: boolean;
  onPlaceOnFloor?: (x: number, y: number, z: number) => void;
  onSelectPlacedItem?: (itemId: string) => void;
}

type DayPeriod = 'morning' | 'afternoon' | 'evening' | 'night';

interface DayLightingPreset {
  bg: string;
  sky: string;
  beam: string;
  beamOpacity: number;
  dirColor: string;
  dirIntensity: number;
  dirPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  envIntensity: number;
}

const DAY_PRESETS: Record<DayPeriod, DayLightingPreset> = {
  morning: {
    bg: '#D4DEB3',
    sky: '#9AD4EE',
    beam: '#FFF4C2',
    beamOpacity: 0.24,
    dirColor: '#FFE8B5',
    dirIntensity: 1.85,
    dirPos: [-6.8, 7.2, 2.0],
    hemiSky: '#DCEEFF',
    hemiGround: '#8D7556',
    hemiIntensity: 0.72,
    envIntensity: 0.36,
  },
  afternoon: {
    bg: '#C8D8A8',
    sky: '#88C8E8',
    beam: '#FFF6D0',
    beamOpacity: 0.2,
    dirColor: '#FFF5DD',
    dirIntensity: 1.95,
    dirPos: [-6.0, 8.8, 1.4],
    hemiSky: '#D8EEFF',
    hemiGround: '#9A805E',
    hemiIntensity: 0.76,
    envIntensity: 0.38,
  },
  evening: {
    bg: '#C6A387',
    sky: '#C9684B',
    beam: '#FFB673',
    beamOpacity: 0.25,
    dirColor: '#FF9E64',
    dirIntensity: 1.65,
    dirPos: [-7.2, 5.2, 0.8],
    hemiSky: '#FFD2B8',
    hemiGround: '#6E5648',
    hemiIntensity: 0.68,
    envIntensity: 0.3,
  },
  night: {
    bg: '#2A3147',
    sky: '#242B4A',
    beam: '#98B4F2',
    beamOpacity: 0.16,
    dirColor: '#86A4E8',
    dirIntensity: 1.05,
    dirPos: [-6.6, 7.8, 1.6],
    hemiSky: '#5C73B8',
    hemiGround: '#2D2B38',
    hemiIntensity: 0.56,
    envIntensity: 0.2,
  },
};

const RAIN_PRESET: DayLightingPreset = {
  bg: '#8C9CAE',
  sky: '#667C96',
  beam: '#B7CCE6',
  beamOpacity: 0.11,
  dirColor: '#B8CDE8',
  dirIntensity: 1.05,
  dirPos: [-6.2, 7.8, 1.4],
  hemiSky: '#9EB8D8',
  hemiGround: '#59616E',
  hemiIntensity: 0.72,
  envIntensity: 0.28,
};

const SLEEP_MOON_PRESET: DayLightingPreset = {
  bg: '#1B2133',
  sky: '#181E34',
  beam: '#6D8CE0',
  beamOpacity: 0.11,
  dirColor: '#4E6BC4',
  dirIntensity: 0.58,
  dirPos: [-6.6, 7.8, 1.6],
  hemiSky: '#2E3D6B',
  hemiGround: '#191824',
  hemiIntensity: 0.42,
  envIntensity: 0.12,
};

const DEFAULT_CAMERA_POS = new THREE.Vector3(6.8, 5.4, 6.8);
const DEFAULT_CAMERA_TARGET = new THREE.Vector3(-0.08, 0.72, -0.08);
const AVATAR_FOCUS_DIR = new THREE.Vector3(0.64, 0.35, 0.68).normalize();

function computeResponsiveFov(aspect: number): number {
  return THREE.MathUtils.clamp(34 + (0.95 - aspect) * 28, 34, 48);
}

function getDayPeriod(): DayPeriod {
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 20) return 'evening';
  return 'night';
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') as WebGL2RenderingContext | null;
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch {
    return true;
  }
}

export const SandboxRoomCanvas: React.FC<SandboxRoomCanvasProps> = ({
  roomKey = 'living-room',
  showPet = true,
  roomColorOverrides,
  memberAvatarTraits = null,
  avatarFocus = false,
  behavior,
  customization = DEFAULT_CUSTOMIZATION,
  habitHistory = null,
  sleepLightsOff,
  actionEvent,
  soundTestEvent = null,
  resetViewNonce = 0,
  onStatusChange,
  onWeatherChange,
  onActiveActionChange,
  onToggleLampFromRoom,
  onCycleWeatherFromRoom,
  onHabitEvent,
  placedItems = [],
  placementActive = false,
  onPlaceOnFloor,
  onSelectPlacedItem,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const behaviorRef = useRef<SandboxBehaviorConfig>(behavior);
  behaviorRef.current = behavior;

  const habitHistoryRef = useRef<PetHabitHistory | null>(habitHistory);
  habitHistoryRef.current = habitHistory;

  const customizationRef = useRef<PetSandboxCustomization>(customization);
  const customDirtyRef = useRef<boolean>(true);
  useEffect(() => {
    customizationRef.current = customization;
    customDirtyRef.current = true;
  }, [customization]);

  const sleepLightsRef = useRef<boolean>(sleepLightsOff);
  const prevSleepRef = useRef<boolean>(sleepLightsOff);
  sleepLightsRef.current = sleepLightsOff;

  const onStatusRef = useRef(onStatusChange);
  onStatusRef.current = onStatusChange;

  const onWeatherRef = useRef(onWeatherChange);
  onWeatherRef.current = onWeatherChange;

  const onActiveActionRef = useRef(onActiveActionChange);
  onActiveActionRef.current = onActiveActionChange;

  const onToggleLampFromRoomRef = useRef(onToggleLampFromRoom);
  onToggleLampFromRoomRef.current = onToggleLampFromRoom;

  const onCycleWeatherFromRoomRef = useRef(onCycleWeatherFromRoom);
  onCycleWeatherFromRoomRef.current = onCycleWeatherFromRoom;

  const onHabitEventRef = useRef(onHabitEvent);
  onHabitEventRef.current = onHabitEvent;

  const placedItemsRef = useRef<PlacedRoomItem[]>(placedItems);
  placedItemsRef.current = placedItems;

  const placementActiveRef = useRef<boolean>(placementActive);
  placementActiveRef.current = placementActive;

  const onPlaceOnFloorRef = useRef(onPlaceOnFloor);
  onPlaceOnFloorRef.current = onPlaceOnFloor;

  const onSelectPlacedItemRef = useRef(onSelectPlacedItem);
  onSelectPlacedItemRef.current = onSelectPlacedItem;

  const syncPlacedItemsRef = useRef<((items: PlacedRoomItem[]) => void) | null>(null);

  useEffect(() => {
    syncPlacedItemsRef.current?.(placedItems);
  }, [placedItems]);

  const memberAvatarTraitsRef = useRef<HumanAppearanceTraits | null>(memberAvatarTraits);
  memberAvatarTraitsRef.current = memberAvatarTraits;
  const syncHumanAvatarRef = useRef<((traits: HumanAppearanceTraits | null) => void) | null>(null);

  useEffect(() => {
    syncHumanAvatarRef.current?.(memberAvatarTraits);
  }, [memberAvatarTraits]);

  const avatarFocusRef = useRef<boolean>(avatarFocus);
  avatarFocusRef.current = avatarFocus;
  const syncAvatarFocusRef = useRef<((focused: boolean) => void) | null>(null);

  useEffect(() => {
    syncAvatarFocusRef.current?.(avatarFocus);
  }, [avatarFocus]);

  const commandQueueRef = useRef<{
    triggerAction?: Exclude<SandboxActionId, 'sleep'>;
    testSound?: DogSoundType;
    resetCamera?: boolean;
  }>({});

  const lastHandledNonceRef = useRef<number>(0);
  const lastSoundNonceRef = useRef<number>(0);
  const lastResetNonceRef = useRef<number>(0);

  useEffect(() => {
    if (actionEvent && actionEvent.nonce !== lastHandledNonceRef.current) {
      lastHandledNonceRef.current = actionEvent.nonce;
      commandQueueRef.current.triggerAction = actionEvent.type;
    }
  }, [actionEvent]);

  useEffect(() => {
    if (soundTestEvent && soundTestEvent.nonce !== lastSoundNonceRef.current) {
      lastSoundNonceRef.current = soundTestEvent.nonce;
      commandQueueRef.current.testSound = soundTestEvent.type;
    }
  }, [soundTestEvent]);

  useEffect(() => {
    if (resetViewNonce !== lastResetNonceRef.current) {
      lastResetNonceRef.current = resetViewNonce;
      commandQueueRef.current.resetCamera = true;
    }
  }, [resetViewNonce]);

  useEffect(() => {
    if (showPet && sleepLightsOff && !prevSleepRef.current) {
      retroAudio.playLullaby();
    }
    prevSleepRef.current = sleepLightsOff;
  }, [showPet, sleepLightsOff]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    const initW = Math.max(container.clientWidth, 1);
    const initH = Math.max(container.clientHeight, 1);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className =
      'w-full h-full block touch-none outline-none cursor-grab active:cursor-grabbing';
    renderer.domElement.style.imageRendering = 'auto';
    renderer.domElement.setAttribute(
      'aria-label',
      showPet ? 'Interactive 3D voxel pet diorama' : 'Interactive 3D voxel room',
    );
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    // Scene, Horizon Fog & Studio Environment
    const scene = new THREE.Scene();
    const initialCustom = customizationRef.current;
    const initialPeriod: DayPeriod =
      initialCustom.house.timeLighting === 'auto'
        ? getDayPeriod()
        : initialCustom.house.timeLighting === 'day'
          ? 'afternoon'
          : initialCustom.house.timeLighting;
    let weatherMode: WeatherMode =
      initialCustom.house.windowWeather === 'auto'
        ? initialPeriod === 'night'
          ? 'night'
          : 'clear'
        : initialCustom.house.windowWeather;
    let lastReportedWeather: WeatherMode = weatherMode;
    onWeatherRef.current?.(weatherMode);

    const initialPreset = DAY_PRESETS[initialPeriod];
    const bgColor = new THREE.Color(initialPreset.bg);
    scene.background = bgColor;
    const fog = new THREE.Fog(initialPreset.bg, 15, 36);
    scene.fog = fog;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = initialPreset.envIntensity;

    // Camera & OrbitControls
    const initAspect = initW / initH;
    const camera = new THREE.PerspectiveCamera(
      computeResponsiveFov(initAspect),
      initAspect,
      0.1,
      60,
    );
    camera.position.copy(DEFAULT_CAMERA_POS);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(DEFAULT_CAMERA_TARGET);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    const applyDefaultOrbitLimits = () => {
      controls.minPolarAngle = 0.56;
      controls.maxPolarAngle = 1.15;
      controls.minAzimuthAngle = 0.28;
      controls.maxAzimuthAngle = 1.28;
      controls.minDistance = 6.8;
    };

    const applyAvatarOrbitLimits = () => {
      controls.minPolarAngle = 0.4;
      controls.maxPolarAngle = 1.32;
      controls.minAzimuthAngle = 0.15;
      controls.maxAzimuthAngle = 1.42;
      controls.minDistance = 3.6;
    };

    applyDefaultOrbitLimits();
    controls.maxDistance = 12.8;
    controls.update();

    const savedCamPos = DEFAULT_CAMERA_POS.clone();
    const savedCamTarget = DEFAULT_CAMERA_TARGET.clone();
    const camGoalPos = DEFAULT_CAMERA_POS.clone();
    const camGoalTarget = DEFAULT_CAMERA_TARGET.clone();
    let hasSavedPreFocus = false;
    let camAnimating = false;
    let restoreDefaultLimitsOnArrive = false;

    const handleControlsStart = () => {
      camAnimating = false;
      if (!avatarFocusRef.current) {
        applyDefaultOrbitLimits();
        restoreDefaultLimitsOnArrive = false;
        hasSavedPreFocus = false;
      }
    };
    controls.addEventListener('start', handleControlsStart);

    // Lighting
    const hemiLight = new THREE.HemisphereLight(
      initialPreset.hemiSky,
      initialPreset.hemiGround,
      initialPreset.hemiIntensity,
    );
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(initialPreset.dirColor, initialPreset.dirIntensity);
    dirLight.position.set(...initialPreset.dirPos);
    dirLight.castShadow = !isSoftwareGl;
    dirLight.shadow.mapSize.set(2048, 2048);
    dirLight.shadow.camera.left = -5.5;
    dirLight.shadow.camera.right = 5.5;
    dirLight.shadow.camera.top = 5.5;
    dirLight.shadow.camera.bottom = -5.5;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 20;
    dirLight.shadow.bias = -0.0008;
    dirLight.shadow.normalBias = 0.025;
    scene.add(dirLight);

    // Build Room, Optional Pet, and Effects
    const tracker = createVoxelResourceTracker();
    const room = buildVoxelRoom(tracker, roomColorOverrides);
    room.applyDecorAndHouse(initialCustom.decor, initialCustom.house);
    scene.add(room.roomGroup);

    const startRugVisible = initialCustom.decor.rug !== 'off';
    const pet = showPet ? buildVoxelPet(tracker) : null;
    if (pet) {
      pet.applyLookCustomization(initialCustom.look);
      pet.rootGroup.position.set(
        room.rugSpot.x,
        getFloorHeightAt(room.rugSpot.x, room.rugSpot.z, startRugVisible),
        room.rugSpot.z,
      );
      scene.add(pet.rootGroup);
    }

    let human: VoxelHumanRefs | null = null;

    const syncHumanAvatar = (traits: HumanAppearanceTraits | null) => {
      if (!traits) {
        if (human) {
          human.rootGroup.visible = false;
        }
        return;
      }
      if (!human) {
        human = buildVoxelHuman(tracker, traits);
        const rugVisibleNow = customizationRef.current.decor.rug !== 'off';
        human.rootGroup.position.set(
          room.rugSpot.x,
          getFloorHeightAt(room.rugSpot.x, room.rugSpot.z, rugVisibleNow),
          room.rugSpot.z,
        );
        human.rootGroup.rotation.y = Math.atan2(
          camera.position.x - human.rootGroup.position.x,
          camera.position.z - human.rootGroup.position.z,
        );
        scene.add(human.rootGroup);
      } else {
        human.applyTraits(traits);
      }
      human.rootGroup.visible = true;
    };
    syncHumanAvatarRef.current = syncHumanAvatar;
    syncHumanAvatar(memberAvatarTraitsRef.current);

    const setAvatarFocusGoals = () => {
      const floorY = getFloorHeightAt(
        room.rugSpot.x,
        room.rugSpot.z,
        customizationRef.current.decor.rug !== 'off',
      );
      const halfFovRad = THREE.MathUtils.degToRad(camera.fov * 0.5);
      const focusDist = THREE.MathUtils.clamp(2.02 / Math.tan(halfFovRad), 4.6, 6.75);
      camGoalTarget.set(room.rugSpot.x, floorY + 0.24, room.rugSpot.z);
      camGoalPos.copy(camGoalTarget).addScaledVector(AVATAR_FOCUS_DIR, focusDist);
    };

    const triggerCameraReset = () => {
      if (avatarFocusRef.current) {
        applyAvatarOrbitLimits();
        setAvatarFocusGoals();
        restoreDefaultLimitsOnArrive = false;
      } else {
        camGoalPos.copy(DEFAULT_CAMERA_POS);
        camGoalTarget.copy(DEFAULT_CAMERA_TARGET);
        hasSavedPreFocus = false;
        restoreDefaultLimitsOnArrive = true;
      }
      camAnimating = true;
    };

    const syncAvatarFocus = (focused: boolean) => {
      if (focused) {
        if (!hasSavedPreFocus) {
          savedCamPos.copy(camera.position);
          savedCamTarget.copy(controls.target);
          hasSavedPreFocus = true;
        }
        applyAvatarOrbitLimits();
        setAvatarFocusGoals();
        restoreDefaultLimitsOnArrive = false;
        camAnimating = true;
      } else if (hasSavedPreFocus) {
        camGoalPos.copy(savedCamPos);
        camGoalTarget.copy(savedCamTarget);
        restoreDefaultLimitsOnArrive = true;
        camAnimating = true;
      } else {
        applyDefaultOrbitLimits();
      }
    };

    syncAvatarFocusRef.current = syncAvatarFocus;
    if (avatarFocusRef.current) {
      syncAvatarFocus(true);
    }

    const effects = createVoxelEffects(
      room.roomGroup,
      tracker,
      () => {
        retroAudio.playBounce();
      },
      () => {
        retroAudio.playBubblePop();
      },
    );
    effects.setRugVisible(startRugVisible);

    // Dedicated group for user-placed items (wall PNG cutouts + floor/table 3D primitive groups)
    let itemsDisposed = false;
    const placedItemsGroup = new THREE.Group();
    scene.add(placedItemsGroup);
    const builtItemsMap = new Map<string, { object: THREE.Object3D; dispose: () => void }>();
    const pendingItemIds = new Set<string>();

    const syncPlacedItems = (items: PlacedRoomItem[]) => {
      if (itemsDisposed) return;
      const keepIds = new Set(items.map((item) => item.id));

      for (const [id, built] of builtItemsMap.entries()) {
        if (!keepIds.has(id)) {
          placedItemsGroup.remove(built.object);
          built.dispose();
          builtItemsMap.delete(id);
        }
      }

      for (const item of items) {
        const existing = builtItemsMap.get(item.id);
        if (existing) {
          existing.object.position.set(item.x, item.y, item.z);
          continue;
        }
        if (item.spot !== 'wall' && item.modelParts && item.modelParts.length > 0) {
          try {
            const built = buildModelGroup(item.modelParts);
            built.object.userData.placedItemId = item.id;
            built.object.position.set(item.x, item.y, item.z);
            placedItemsGroup.add(built.object);
            builtItemsMap.set(item.id, built);
          } catch (err) {
            console.warn('[model-item] failed to build:', err instanceof Error ? err.message : err);
          }
          continue;
        }
        if (pendingItemIds.has(item.id)) continue;
        pendingItemIds.add(item.id);
        buildVoxelItemMesh(item.pngDataUrl, item.spot)
          .then((built) => {
            pendingItemIds.delete(item.id);
            const stillWanted = placedItemsRef.current.some((entry) => entry.id === item.id);
            if (itemsDisposed || !stillWanted) {
              built.dispose();
              return;
            }
            const latest = placedItemsRef.current.find((entry) => entry.id === item.id) ?? item;
            built.mesh.userData.placedItemId = latest.id;
            built.mesh.position.set(latest.x, latest.y, latest.z);
            placedItemsGroup.add(built.mesh);
            builtItemsMap.set(item.id, { object: built.mesh, dispose: built.dispose });
          })
          .catch((err) => {
            pendingItemIds.delete(item.id);
            console.warn('[voxel-item] failed to build:', err instanceof Error ? err.message : err);
          });
      }
    };

    syncPlacedItemsRef.current = syncPlacedItems;
    syncPlacedItems(placedItemsRef.current);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pre-allocated math helpers
    const targetBgColor = new THREE.Color();
    const targetSkyColor = new THREE.Color();
    const targetBeamColor = new THREE.Color();
    const targetDirColor = new THREE.Color();
    const targetHemiSky = new THREE.Color();
    const targetHemiGround = new THREE.Color();
    const targetDirPos = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const ndcPointer = new THREE.Vector2();
    const bedEdgeSpot = new THREE.Vector3(-0.95, 0.04, -1.15);
    const bowlTargetLook = new THREE.Vector3(1.95, 0.2, 1.95);
    const windowTargetLook = new THREE.Vector3(-3.28, 1.45, 0);
    const lampTargetLook = new THREE.Vector3(-0.72, 0.85, -2.72);
    const plantTargetLook = new THREE.Vector3(2.35, 0.58, -2.35);
    const posterTargetLook = new THREE.Vector3(0.62, 1.78, -3.14);
    const bedTargetLook = new THREE.Vector3(-1.82, 0.36, -1.82);
    const lastTapFocus = new THREE.Vector3();
    let tapFocusTimer = 0;

    // Interactive room prop state & zero-LLM instinct state
    let lampOn = initialCustom.decor.lamp !== 'off';
    let currentPeriod: DayPeriod = initialPeriod;
    let prevObservedLampOn = lampOn;
    let prevObservedWeather: WeatherMode = weatherMode;
    let idleSecondsSinceAction = 0;
    let activeMicroHabit: MicroHabitId = 'none';
    let microHabitTimer = 0;
    let microHabitCooldown = 3.6;
    let instinctGazeTarget: RoomGazeTarget = null;
    let instinctGazeTimer = 0;
    let restlessnessBias = 0.45;
    let curiosityBias = 0.55;
    let reactionCooldown = 0;
    let plantShakeAmp = 0;
    let plantShakePhase = 0;
    let petSizeScale = pet ? pet.getSizeScale() : 1;
    customDirtyRef.current = false;

    // Strict Single Finite State Machine (FSM)
    type PetFsmState =
      | 'idle'
      | 'walking'
      | 'eating'
      | 'playing'
      | 'petted'
      | 'sleeping'
      | 'bathing'
      | 'barking';

    type WalkSubPhase = 'wander' | 'loop' | 'social_wait' | 'social_retreat';
    type EatSubPhase = 'approach' | 'nibble';
    type PlaySubPhase = 'play_bow' | 'chase';
    type SleepSubPhase = 'entering' | 'curled' | 'exiting';
    type BathSubPhase = 'bubbles' | 'shake';

    let fsmState: PetFsmState = 'idle';
    let walkSubPhase: WalkSubPhase = 'wander';
    let eatSubPhase: EatSubPhase = 'approach';
    let playSubPhase: PlaySubPhase = 'play_bow';
    let sleepSubPhase: SleepSubPhase = 'entering';
    let bathSubPhase: BathSubPhase = 'bubbles';

    const petPos = new THREE.Vector3().copy(room.rugSpot);
    const targetPos = new THREE.Vector3().copy(room.rugSpot);
    let petYaw = 0.45;
    let targetYaw = 0.45;
    let walkLoopPhase = 0;
    let stateTimer = 1.6;
    let blinkTimer = 2.6;
    let earTwitchTimer = 2.0;
    let earTwitchSide: 'left' | 'right' = 'left';
    let quirkTimer = 3.2;
    let activeQuirk: QuirkId | null = null;
    let quirkDuration = 0;
    let happyTimer = 0;
    let sleepyBlinkTimer = 0;
    let treatsTimer = 0;
    let ballTimer = 0;
    let pantTimer = 0;
    let playBowTimer = 0;
    let playActionCooldown = 0;
    let ballNudgeCooldown = 0;
    let hopY = 0;
    let scaleX = 1;
    let scaleY = 1;
    let scaleZ = 1;
    let lidClose = 0;
    let tongueExtend = 0;
    let jawAngle = 0;
    let playBowAmount = 0;
    let bodyPitch = 0;
    let vocalAnimType: DogSoundType | null = null;
    let vocalAnimTimer = 0;
    let vocalAnimDuration = 0;
    let pantSoundCooldown = 0;
    let playVocalCooldown = 0;
    let walkBarkCooldown = 2.6;
    let snoreSoundCooldown = 1.3;
    let leftEarBaseZ = -0.24;
    let rightEarBaseZ = 0.24;
    let leftEarTipZ = 0.16;
    let rightEarTipZ = -0.16;
    let leftBrowY = 0.315;
    let rightBrowY = 0.315;
    let leftBrowRotZ = 0;
    let rightBrowRotZ = 0;
    let particleCooldown = 0;
    let prevHopY = 0;
    let lastWalkActive = false;
    let lastBathActive = false;
    let lastEmittedStatus = '';
    let elapsed = 0;
    let lastTime = performance.now();

    const emitStatus = (text: string) => {
      if (text !== lastEmittedStatus) {
        lastEmittedStatus = text;
        onStatusRef.current?.(text);
      }
    };

    const getSpeed = (style: EnergyStyle): number => {
      switch (style) {
        case 'zoomies':
          return 3.4;
        case 'balanced':
          return 1.65;
        case 'chill':
          return 0.95;
        case 'sleepy':
          return 0.78;
      }
    };

    const startVocalAnim = (type: DogSoundType, duration: number) => {
      vocalAnimType = type;
      vocalAnimTimer = duration;
      vocalAnimDuration = duration;
    };

    const transitionTo = (nextState: PetFsmState, nextTimer: number) => {
      if (fsmState !== nextState) {
        if (fsmState === 'playing') {
          ballTimer = 0;
          playBowTimer = 0;
          effects.hideBall();
        }
        if (fsmState === 'eating') {
          treatsTimer = 0;
          room.treatGroup.visible = false;
        }
        if (fsmState === 'idle') {
          activeQuirk = null;
          quirkDuration = 0;
        }
        if (fsmState === 'sleeping' && nextState !== 'sleeping') {
          // Gently step clear of bed footprint without mid-air teleportation
          if (petPos.x < -1.0 && petPos.z < -1.05) {
            const rugOn = customizationRef.current.decor.rug !== 'off';
            petPos.set(
              bedEdgeSpot.x,
              getFloorHeightAt(bedEdgeSpot.x, bedEdgeSpot.z, rugOn),
              bedEdgeSpot.z,
            );
          }
        }
        if (nextState !== 'barking' && nextState !== 'petted') {
          vocalAnimType = null;
          vocalAnimTimer = 0;
        }
      }
      fsmState = nextState;
      stateTimer = nextTimer;
    };

    let lastPetReactionAt = 0;
    const triggerPetReaction = (fromRoom = false) => {
      if (!pet) return;
      const now = performance.now();
      if (now - lastPetReactionAt < 400) return;
      lastPetReactionAt = now;
      idleSecondsSinceAction = 0;
      if (fromRoom) {
        onHabitEventRef.current?.('pet', currentPeriod, weatherMode, lampOn);
      }

      if (fsmState === 'sleeping' && sleepSubPhase === 'curled') {
        retroAudio.playWhine();
        startVocalAnim('whine', 0.48);
        sleepyBlinkTimer = 0.75;
        effects.spawnSparkle(petPos.x, petPos.y + 0.1, petPos.z);
        emitStatus('SLEEPY SIGH');
        return;
      }
      retroAudio.playHappyYip(true);
      startVocalAnim('yip', 0.38);
      transitionTo('petted', 1.45);
      happyTimer = 1.45;
      for (let i = 0; i < 5; i++) {
        effects.spawnSparkle(petPos.x, petPos.y, petPos.z);
      }
      emitStatus('HAPPY WIGGLE!');
    };

    const applyRoomReaction = (reaction: RoomReaction | null) => {
      if (!pet || !reaction || reactionCooldown > 0) return;
      if (fsmState === 'eating' || fsmState === 'bathing' || fsmState === 'playing') return;
      if (sleepLightsRef.current && reaction.microHabit !== 'cozy_sigh') return;

      reactionCooldown = 0.65;
      instinctGazeTarget = reaction.gazeTarget;
      instinctGazeTimer = 2.8;
      activeMicroHabit = reaction.microHabit;
      microHabitTimer = 1.65;
      if (reaction.tailBoost > 0 && fsmState !== 'sleeping') {
        happyTimer = Math.max(happyTimer, 0.95);
      }
      if (reaction.shouldWanderToWindow && fsmState === 'idle' && petPos.distanceTo(room.windowSpot) > 0.35) {
        targetPos.copy(room.windowSpot);
        walkSubPhase = 'wander';
        transitionTo('walking', 4.6);
      }
      emitStatus(reaction.statusText);
    };

    const pickNextIdleAction = (cfg: SandboxBehaviorConfig) => {
      const rugOn = customizationRef.current.decor.rug !== 'off';
      const decision = evaluateInstinct({
        traits: {
          energyStyle: cfg.energyStyle,
          socialStyle: cfg.socialStyle,
          idleHabit: cfg.idleHabit,
        },
        period: currentPeriod,
        weather: weatherMode,
        lampOn,
        sleepLightsOff: sleepLightsRef.current,
        localHour: new Date().getHours(),
        habitHistory: habitHistoryRef.current,
        idleSeconds: idleSecondsSinceAction,
        nowMs: Date.now(),
      });

      restlessnessBias = decision.restlessnessBias;
      curiosityBias = decision.curiosityBias;
      if (decision.gazeTarget) {
        instinctGazeTarget = decision.gazeTarget;
        instinctGazeTimer = 2.6;
      }

      if (
        decision.preferredIdleHabit === 'curled_nap' ||
        (cfg.energyStyle === 'sleepy' && Math.random() < 0.72)
      ) {
        sleepSubPhase = 'entering';
        transitionTo('sleeping', 6.0 * decision.idleCadenceMultiplier);
        emitStatus(currentPeriod === 'night' && !lampOn ? 'SETTLING IN' : 'HEADING TO BED');
        return;
      }

      if (decision.preferredIdleHabit === 'window_watch') {
        if (petPos.distanceTo(room.windowSpot) > 0.25) {
          targetPos.copy(room.windowSpot);
          walkSubPhase = 'wander';
          transitionTo('walking', 5.0);
          emitStatus(weatherMode === 'rain' ? 'LISTENING TO RAIN' : 'WALKING TO WINDOW');
        } else {
          activeMicroHabit = weatherMode === 'rain' ? 'window_tilt' : 'ear_perk_scan';
          microHabitTimer = 2.2;
          instinctGazeTarget = 'window';
          instinctGazeTimer = 3.2;
          transitionTo('idle', 3.2 * decision.idleCadenceMultiplier);
          targetYaw = -Math.PI / 2;
          emitStatus(weatherMode === 'rain' ? 'RAIN WATCH' : 'WATCHING WINDOW');
        }
        return;
      }

      if (decision.preferredIdleHabit === 'sit_alert' && cfg.energyStyle !== 'zoomies') {
        if (petPos.distanceTo(room.rugSpot) > 0.3) {
          targetPos.set(
            room.rugSpot.x,
            getFloorHeightAt(room.rugSpot.x, room.rugSpot.z, rugOn),
            room.rugSpot.z,
          );
          walkSubPhase = 'wander';
          transitionTo('walking', 4.5);
        } else {
          activeMicroHabit = decision.microHabit;
          microHabitTimer = 1.9;
          transitionTo('idle', 2.6 * decision.idleCadenceMultiplier);
          targetYaw = 0.65;
          emitStatus(decision.statusHint);
        }
        return;
      }

      if (cfg.energyStyle === 'zoomies' || decision.preferredIdleHabit === 'wander') {
        const rand = clampToOpenFloor(
          (Math.random() - 0.5) * 4.2,
          (Math.random() - 0.5) * 4.2,
        );
        targetPos.set(rand.x, getFloorHeightAt(rand.x, rand.z, rugOn), rand.z);
        walkSubPhase = 'wander';
        transitionTo('walking', cfg.energyStyle === 'zoomies' ? 2.4 : 4.5);
        emitStatus(cfg.energyStyle === 'zoomies' ? 'ZOOMIES!' : decision.statusHint);
      } else {
        activeMicroHabit = decision.microHabit;
        microHabitTimer = 1.9;
        transitionTo('idle', 2.2 * decision.idleCadenceMultiplier);
        emitStatus(decision.statusHint);
      }
    };

    // Raycasting: Pet, Lamp, Plant, Window, Floor + Double-tap camera reset
    let isSwipingPet = false;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let pointerMovedDist = 0;
    let lastSwipeAt = 0;
    let lastEmptyTapAt = 0;
    let lastRoomTapAt = 0;

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndcPointer.x = ((clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      ndcPointer.y = -((clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
      raycaster.setFromCamera(ndcPointer, camera);
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      pointerMovedDist = 0;
      updateNdc(e.clientX, e.clientY);

      const candidates: THREE.Object3D[] = [room.lampHitBox];
      if (pet) candidates.unshift(pet.petHitBox);
      if (room.plantGroup.visible) candidates.push(room.plantHitBox);
      const hits = raycaster.intersectObjects(candidates, false);
      const petHit = pet ? hits.find((h) => h.object === pet.petHitBox) : undefined;
      // Pet wins pointerdown if unoccluded or closest interactive target
      if (
        pet &&
        petHit &&
        (hits[0]?.object === pet.petHitBox || petHit.distance <= (hits[0]?.distance ?? 0) + 0.15)
      ) {
        isSwipingPet = true;
        controls.enabled = false;
        triggerPetReaction(true);
      } else {
        isSwipingPet = false;
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      pointerMovedDist = Math.max(pointerMovedDist, dist);

      if (!pet || !isSwipingPet) return;
      const now = performance.now();
      if (now - lastSwipeAt < 420) return;

      updateNdc(e.clientX, e.clientY);
      if (raycaster.intersectObject(pet.petHitBox, false).length > 0) {
        lastSwipeAt = now;
        triggerPetReaction(true);
      }
    };

    const handleWindowBlur = () => {
      isSwipingPet = false;
      controls.enabled = true;
    };

    const handlePointerUp = (e: PointerEvent) => {
      const wasSwiping = isSwipingPet;
      isSwipingPet = false;
      controls.enabled = true;

      if (wasSwiping || pointerMovedDist >= 8) return;

      const nowTap = performance.now();
      if (nowTap - lastRoomTapAt < 300) return;

      updateNdc(e.clientX, e.clientY);

      // Depth-sorted nearest-hit priority across room fixtures so front props occlude rear ones
      const propTargets: THREE.Object3D[] = [
        room.lampHitBox,
        room.windowHitBox,
        room.floorCollider,
      ];
      if (room.plantGroup.visible) {
        propTargets.push(room.plantHitBox);
      }
      const nearestHits = raycaster.intersectObjects(propTargets, false);

      if (!placementActiveRef.current && human && human.rootGroup.visible) {
        const avatarHits = raycaster.intersectObject(human.hitBox, false);
        if (avatarHits.length > 0) {
          const isCloserThanProps =
            nearestHits.length === 0 || avatarHits[0].distance <= nearestHits[0].distance + 0.15;
          if (isCloserThanProps) {
            lastRoomTapAt = nowTap;
            human.triggerWave();
            emitStatus('WAVING');
            return;
          }
        }
      }

      if (!placementActiveRef.current && placedItemsGroup.children.length > 0) {
        const itemHits = raycaster.intersectObjects(placedItemsGroup.children, true);
        if (itemHits.length > 0) {
          const itemHit = itemHits[0];
          const isCloserThanProps =
            nearestHits.length === 0 || itemHit.distance <= nearestHits[0].distance + 0.15;
          if (isCloserThanProps) {
            let cursor: THREE.Object3D | null = itemHit.object;
            let hitItemId: string | undefined;
            while (cursor) {
              if (typeof cursor.userData.placedItemId === 'string') {
                hitItemId = cursor.userData.placedItemId;
                break;
              }
              cursor = cursor.parent;
            }
            if (hitItemId) {
              lastRoomTapAt = nowTap;
              onSelectPlacedItemRef.current?.(hitItemId);
              const matched = placedItemsRef.current.find((entry) => entry.id === hitItemId);
              if (matched) {
                emitStatus(matched.name.toUpperCase());
              }
              return;
            }
          }
        }
      }

      if (nearestHits.length === 0) {
        if (nowTap - lastEmptyTapAt < 320) {
          triggerCameraReset();
        }
        lastEmptyTapAt = nowTap;
        return;
      }

      const closestHit = nearestHits[0];

      // 1. Lamp -> Toggle warm point light & sync DECOR lamp state
      if (closestHit.object === room.lampHitBox) {
        lastRoomTapAt = nowTap;
        lampOn = !lampOn;
        retroAudio.playLampClick(lampOn);
        onToggleLampFromRoomRef.current?.();
        onHabitEventRef.current?.('lamp_toggle', currentPeriod, weatherMode, lampOn);
        emitStatus(lampOn ? 'LAMP ON' : 'LAMP OFF');
        return;
      }

      // 2. Plant -> Rustle & leaf flecks (only while visible)
      if (closestHit.object === room.plantHitBox && room.plantGroup.visible) {
        lastRoomTapAt = nowTap;
        plantShakeAmp = 0.25;
        plantShakePhase = 0;
        effects.spawnLeafRustle(2.35, 0.04, -2.35);
        retroAudio.playRustle();
        if (pet) {
          onHabitEventRef.current?.('plant_rustle', currentPeriod, weatherMode, lampOn);
          applyRoomReaction(evaluateRoomReaction('plant_rustle', currentPeriod, sleepLightsRef.current));
        } else {
          emitStatus('PLANT RUSTLED');
        }
        return;
      }

      // 3. Window -> Cycle outdoor weather & sync HOUSE window state
      if (closestHit.object === room.windowHitBox) {
        lastRoomTapAt = nowTap;
        retroAudio.playWindowToggle();
        onHabitEventRef.current?.('weather_toggle', currentPeriod, weatherMode, lampOn);
        onCycleWeatherFromRoomRef.current?.();
        return;
      }

      // 4. Floor / Rug -> Place item when in placement mode, otherwise ripple + pet walk
      lastRoomTapAt = nowTap;
      idleSecondsSinceAction = 0;
      const rugOn = customizationRef.current.decor.rug !== 'off';
      const pt = clampToOpenFloor(closestHit.point.x, closestHit.point.z);
      effects.spawnRipple(pt.x, pt.z);
      retroAudio.playTapFloor();
      if (placementActiveRef.current && closestHit.object === room.floorCollider) {
        const y = getFloorHeightAt(pt.x, pt.z, rugOn);
        onPlaceOnFloorRef.current?.(pt.x, y, pt.z);
        emitStatus('ITEM PLACED');
        return;
      }
      if (!pet) return;
      onHabitEventRef.current?.('floor_tap', currentPeriod, weatherMode, lampOn);
      lastTapFocus.set(pt.x, 0.15, pt.z);
      tapFocusTimer = 2.6;

      if (sleepLightsRef.current || fsmState === 'eating' || fsmState === 'bathing') return;

      const cfg = behaviorRef.current;
      const dx = pt.x - petPos.x;
      const dz = pt.z - petPos.z;
      const yawToTap = Math.atan2(dx, dz);

      if (cfg.socialStyle === 'bold') {
        targetPos.set(pt.x, getFloorHeightAt(pt.x, pt.z, rugOn), pt.z);
        targetYaw = yawToTap;
        walkSubPhase = 'wander';
        transitionTo('walking', 3.8);
        happyTimer = 1.0;
        emitStatus('RUNNING TO YOU');
      } else if (cfg.socialStyle === 'curious') {
        targetPos.set(pt.x, getFloorHeightAt(pt.x, pt.z, rugOn), pt.z);
        targetYaw = yawToTap;
        walkSubPhase = 'social_wait';
        transitionTo('walking', 0.65);
        emitStatus('CURIOUS HEAD TILT');
      } else if (cfg.socialStyle === 'gentle') {
        const half = clampToOpenFloor(petPos.x + dx * 0.55, petPos.z + dz * 0.55);
        targetPos.set(half.x, getFloorHeightAt(half.x, half.z, rugOn), half.z);
        targetYaw = yawToTap;
        walkSubPhase = 'wander';
        transitionTo('walking', 3.2);
        happyTimer = 0.85;
        emitStatus('GENTLE TROT');
      } else {
        targetPos.set(pt.x, getFloorHeightAt(pt.x, pt.z, rugOn), pt.z);
        targetYaw = yawToTap;
        walkSubPhase = 'social_retreat';
        transitionTo('walking', 0.55);
        emitStatus('SHY STEP BACK');
      }
    };

    const handleDblClick = () => {
      triggerCameraReset();
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        lastTime = performance.now();
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('dblclick', handleDblClick);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleResize = () => {
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      const aspect = w / h;
      const nextRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      camera.aspect = aspect;
      camera.fov = computeResponsiveFov(aspect);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(nextRatio);
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Software WebGL pacing per threejs skill specification
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = clampDeltaTime((now - lastTime) / 1000);
      lastTime = now;
      if (!reducedMotion) {
        elapsed += dt;
      }

      const cfg = behaviorRef.current;
      const custom = customizationRef.current;
      const lightsOff = sleepLightsRef.current;

      // Apply live DECOR, HOUSE, and LOOK updates in-place (zero scene rebuilds!)
      if (customDirtyRef.current) {
        customDirtyRef.current = false;
        room.applyDecorAndHouse(custom.decor, custom.house);
        pet?.applyLookCustomization(custom.look);
        effects.setRugVisible(custom.decor.rug !== 'off');
        lampOn = custom.decor.lamp !== 'off';
      }

      // 1. Lighting, Sky World, Rain, and Interactive Lamp
      const activePeriod: DayPeriod =
        custom.house.timeLighting === 'auto'
          ? getDayPeriod()
          : custom.house.timeLighting === 'day'
            ? 'afternoon'
            : custom.house.timeLighting;
      currentPeriod = activePeriod;

      weatherMode =
        custom.house.windowWeather === 'auto'
          ? activePeriod === 'night'
            ? 'night'
            : 'clear'
          : custom.house.windowWeather;

      if (weatherMode !== lastReportedWeather) {
        lastReportedWeather = weatherMode;
        onWeatherRef.current?.(weatherMode);
      }

      // Subtle zero-LLM room reactions when lamp state or weather shifts
      if (lampOn !== prevObservedLampOn) {
        prevObservedLampOn = lampOn;
        applyRoomReaction(
          evaluateRoomReaction(lampOn ? 'lamp_on' : 'lamp_off', currentPeriod, lightsOff),
        );
      } else if (weatherMode !== prevObservedWeather) {
        prevObservedWeather = weatherMode;
        const trigger =
          weatherMode === 'rain'
            ? 'weather_rain'
            : weatherMode === 'night'
              ? 'weather_night'
              : 'weather_clear';
        applyRoomReaction(evaluateRoomReaction(trigger, currentPeriod, lightsOff));
      }

      const activeDayPreset =
        weatherMode === 'rain'
          ? RAIN_PRESET
          : custom.house.timeLighting === 'auto' && weatherMode === 'night'
            ? DAY_PRESETS.night
            : DAY_PRESETS[activePeriod];
      const targetPreset = lightsOff ? SLEEP_MOON_PRESET : activeDayPreset;
      const lightDamp = Math.min(1, dt * 4.5);

      targetBgColor.set(targetPreset.bg);
      targetSkyColor.set(
        weatherMode === 'night' && !lightsOff ? DAY_PRESETS.night.sky : targetPreset.sky,
      );
      targetBeamColor.set(targetPreset.beam);
      targetDirColor.set(targetPreset.dirColor);
      targetHemiSky.set(targetPreset.hemiSky);
      targetHemiGround.set(targetPreset.hemiGround);
      targetDirPos.set(...targetPreset.dirPos);

      bgColor.lerp(targetBgColor, lightDamp);
      fog.color.copy(bgColor);
      room.skyMaterial.color.lerp(targetSkyColor, lightDamp);
      room.windowBeamMaterial.color.lerp(targetBeamColor, lightDamp);
      room.windowBeamMaterial.opacity +=
        (targetPreset.beamOpacity - room.windowBeamMaterial.opacity) * lightDamp;
      dirLight.color.lerp(targetDirColor, lightDamp);
      dirLight.intensity += (targetPreset.dirIntensity - dirLight.intensity) * lightDamp;
      dirLight.position.lerp(targetDirPos, lightDamp);
      hemiLight.color.lerp(targetHemiSky, lightDamp);
      hemiLight.groundColor.lerp(targetHemiGround, lightDamp);
      hemiLight.intensity += (targetPreset.hemiIntensity - hemiLight.intensity) * lightDamp;
      scene.environmentIntensity +=
        (targetPreset.envIntensity - scene.environmentIntensity) * lightDamp;

      // Lamp warm point light & shade glow
      const targetLampIntensity = lampOn ? 4.2 : 0;
      room.lampLight.intensity = THREE.MathUtils.damp(
        room.lampLight.intensity,
        targetLampIntensity,
        10,
        dt,
      );
      room.lampShadeMaterial.emissiveIntensity = THREE.MathUtils.damp(
        room.lampShadeMaterial.emissiveIntensity,
        lampOn ? 0.55 : 0,
        10,
        dt,
      );
      room.lampBulbMaterial.emissiveIntensity = THREE.MathUtils.damp(
        room.lampBulbMaterial.emissiveIntensity,
        lampOn ? 1.2 : 0,
        10,
        dt,
      );

      // Outdoor world: drifting clouds, starry night, rain
      const showNightSky = lightsOff || weatherMode === 'night';
      room.nightSkyGroup.visible = showNightSky;
      effects.setRaining(weatherMode === 'rain');

      for (let i = 0; i < room.cloudGroups.length; i++) {
        const cloud = room.cloudGroups[i];
        cloud.visible = !showNightSky;
        if (!reducedMotion && cloud.visible) {
          cloud.position.z += (0.18 + i * 0.06) * dt;
          if (cloud.position.z > 2.4) cloud.position.z = -2.4;
        }
      }
      if (showNightSky && !reducedMotion) {
        for (let i = 0; i < room.starMeshes.length; i++) {
          const twinkle = 0.65 + Math.sin(elapsed * 3.5 + i * 1.4) * 0.35;
          room.starMeshes[i].scale.setScalar(twinkle);
        }
      }

      // Plant leaf shake decay
      if (plantShakeAmp > 0.002) {
        plantShakePhase += dt * 28;
        room.plantLeavesGroup.rotation.z = Math.sin(plantShakePhase) * plantShakeAmp;
        room.plantLeavesGroup.rotation.x = Math.cos(plantShakePhase * 0.8) * plantShakeAmp * 0.6;
        plantShakeAmp = THREE.MathUtils.damp(plantShakeAmp, 0, 5.5, dt);
      } else {
        room.plantLeavesGroup.rotation.set(0, 0, 0);
      }

      room.updateDetails?.(elapsed, lightsOff, reducedMotion);

      if (human && human.rootGroup.visible) {
        const y = getFloorHeightAt(
          room.rugSpot.x,
          room.rugSpot.z,
          customizationRef.current.decor.rug !== 'off',
        );
        human.rootGroup.position.y = y;
        human.rootGroup.rotation.y = Math.atan2(
          camera.position.x - human.rootGroup.position.x,
          camera.position.z - human.rootGroup.position.z,
        );
        human.update(elapsed, dt, reducedMotion);
      }

      // 2. Commands (Thumb Deck + Reset View)
      const q = commandQueueRef.current;
      if (q.resetCamera) {
        q.resetCamera = false;
        triggerCameraReset();
      }

      if (pet) {
      if (q.triggerAction) {
        const act = q.triggerAction;
        q.triggerAction = undefined;
        idleSecondsSinceAction = 0;

        if (act === 'pet') {
          triggerPetReaction();
        } else if (act === 'feed' && !lightsOff) {
          treatsTimer = 5.5;
          room.treatGroup.visible = true;
          targetPos.copy(room.bowlSpot);
          eatSubPhase = 'approach';
          transitionTo('eating', 4.5);
          emitStatus('TROTTING TO BOWL');
        } else if (act === 'play' && !lightsOff) {
          if (playActionCooldown > 0) {
            // Strict spam guard across both active play and rapid cross-state taps
          } else if (fsmState === 'playing') {
            if (effects.ballActive) {
              playActionCooldown = 0.55;
              ballTimer = Math.max(ballTimer, 4.8);
              stateTimer = Math.max(stateTimer, 4.8);
              effects.nudgeBall(petPos.x, petPos.z, cfg.energyStyle === 'zoomies');
              emitStatus('NUDGED BALL!');
            }
          } else {
            playActionCooldown = 0.55;
            ballNudgeCooldown = 0.45;
            ballTimer = 6.2;
            playBowTimer = 0.65;
            pantTimer = 3.8;
            pantSoundCooldown = 1.3;
            playVocalCooldown = 1.4;
            playSubPhase = 'play_bow';
            transitionTo('playing', 6.2);
            if (Math.random() > 0.45) {
              retroAudio.playHappyYip(true);
              startVocalAnim('yip', 0.38);
            } else {
              retroAudio.playGrumble();
              startVocalAnim('grumble', 0.45);
            }
            effects.tossBall(petPos.x, petPos.z, cfg.energyStyle === 'zoomies');
            emitStatus(cfg.energyStyle === 'zoomies' ? 'PLAYING (ZOOMIES!)' : 'CHASING BALL');
          }
        } else if (act === 'walk' && !lightsOff) {
          if (fsmState === 'walking' && walkSubPhase === 'loop') {
            transitionTo('idle', 1.4);
            emitStatus('BACK FROM WALK');
          } else {
            walkLoopPhase = 0;
            walkBarkCooldown = 2.2;
            pantSoundCooldown = 1.5;
            walkSubPhase = 'loop';
            transitionTo('walking', 8.5);
            retroAudio.playWalkCue();
            emitStatus('MINI WALK LOOP');
          }
        } else if (act === 'bath' && !lightsOff) {
          if (fsmState !== 'bathing') {
            particleCooldown = 0.05;
            bathSubPhase = 'bubbles';
            transitionTo('bathing', 2.8);
            retroAudio.playBubblePop();
            emitStatus('BUBBLE BATH');
          }
        }
      }

      if (q.testSound) {
        const sType = q.testSound;
        q.testSound = undefined;
        const dur =
          sType === 'bark'
            ? 0.35
            : sType === 'yip'
              ? 0.42
              : sType === 'grumble'
                ? 0.48
                : sType === 'pant'
                  ? 1.15
                  : sType === 'whine'
                    ? 0.56
                    : 1.05;
        if (sType === 'pant') {
          pantTimer = 1.25;
          pantSoundCooldown = 1.25;
        }
        startVocalAnim(sType, dur);
        if (fsmState !== 'sleeping') {
          transitionTo('barking', dur);
        }
        emitStatus(
          sType === 'bark'
            ? 'SOUND: BARK'
            : sType === 'yip'
              ? 'SOUND: HAPPY YIP'
              : sType === 'grumble'
                ? 'SOUND: PLAY GRUMBLE'
                : sType === 'pant'
                  ? 'SOUND: PANT'
                  : sType === 'whine'
                    ? 'SOUND: WHINE'
                    : 'SOUND: SNORE',
        );
      }

      // 3. Sleep Enforcement
      if (lightsOff) {
        if (fsmState !== 'sleeping') {
          sleepSubPhase = 'entering';
          transitionTo('sleeping', 6.5);
          emitStatus('GOING TO BED');
        }
      } else if (
        fsmState === 'sleeping' &&
        sleepSubPhase !== 'exiting' &&
        cfg.energyStyle !== 'sleepy' &&
        cfg.idleHabit !== 'curled_nap'
      ) {
        sleepSubPhase = 'exiting';
        stateTimer = 0.55;
        emitStatus('WOKE UP');
      }

      // 4. Timers
      if (treatsTimer > 0) {
        treatsTimer = Math.max(0, treatsTimer - dt);
        if (treatsTimer === 0 && fsmState !== 'eating') room.treatGroup.visible = false;
      }
      if (ballTimer > 0) {
        ballTimer = Math.max(0, ballTimer - dt);
        if (ballTimer === 0 && fsmState !== 'playing') effects.hideBall();
      }
      if (happyTimer > 0) happyTimer = Math.max(0, happyTimer - dt);
      if (sleepyBlinkTimer > 0) sleepyBlinkTimer = Math.max(0, sleepyBlinkTimer - dt);
      if (tapFocusTimer > 0) tapFocusTimer = Math.max(0, tapFocusTimer - dt);
      if (pantTimer > 0) pantTimer = Math.max(0, pantTimer - dt);
      if (playBowTimer > 0) playBowTimer = Math.max(0, playBowTimer - dt);
      if (playActionCooldown > 0) playActionCooldown = Math.max(0, playActionCooldown - dt);
      if (ballNudgeCooldown > 0) ballNudgeCooldown = Math.max(0, ballNudgeCooldown - dt);
      if (pantSoundCooldown > 0) pantSoundCooldown = Math.max(0, pantSoundCooldown - dt);
      if (playVocalCooldown > 0) playVocalCooldown = Math.max(0, playVocalCooldown - dt);
      if (vocalAnimTimer > 0) {
        vocalAnimTimer = Math.max(0, vocalAnimTimer - dt);
        if (vocalAnimTimer === 0) vocalAnimType = null;
      }
      if (quirkDuration > 0) {
        quirkDuration = Math.max(0, quirkDuration - dt);
        if (quirkDuration === 0) activeQuirk = null;
      }
      if (particleCooldown > 0) particleCooldown -= dt;
      if (reactionCooldown > 0) reactionCooldown = Math.max(0, reactionCooldown - dt);
      if (instinctGazeTimer > 0) {
        const gazeDecay = 1.0 - Math.min(0.35, curiosityBias * 0.35);
        instinctGazeTimer = Math.max(0, instinctGazeTimer - dt * gazeDecay);
        if (instinctGazeTimer === 0) instinctGazeTarget = null;
      }
      if (microHabitTimer > 0) {
        microHabitTimer = Math.max(0, microHabitTimer - dt);
        if (microHabitTimer === 0) activeMicroHabit = 'none';
      }
      if (fsmState === 'idle') {
        idleSecondsSinceAction += dt;
        microHabitCooldown -= dt;
      }

      blinkTimer -= dt;
      if (blinkTimer <= -0.16) {
        blinkTimer = 2.2 + Math.random() * 2.1;
      }

      earTwitchTimer -= dt;
      if (earTwitchTimer <= -0.18) {
        const fidgetFactor = 1.0 - restlessnessBias * 0.35;
        earTwitchTimer = (1.8 + Math.random() * 2.5) * fidgetFactor;
        earTwitchSide = Math.random() > 0.5 ? 'left' : 'right';
      }

      // 5. Reset Per-Frame Pose Targets (Exclusive Single-FSM Outputs)
      let hopYTarget = 0;
      let scaleXTarget = 1;
      let scaleYTarget = 1;
      let scaleZTarget = 1;
      let stridePhase = 0;
      let strideAmp = 0;
      let legsTucked = false;
      let bodyRollTarget = 0;
      let bodyPitchTarget = 0;
      let headPitchTarget = 0;
      let headRollTarget = 0;
      let headYawTarget = 0;
      let earPerkTarget = 0;
      let tailWagSpeed = 4.5;
      let tailWagAmp = 0.25;
      let tailLift = 0;
      let targetLidClose = blinkTimer <= 0 ? 1 : 0;
      let targetJawOpen = 0;
      let targetPlayBow = 0;

      const stepToward = (destX: number, destZ: number, spd: number): boolean => {
        const clampedDest = clampToOpenFloor(destX, destZ);
        const dx = clampedDest.x - petPos.x;
        const dz = clampedDest.z - petPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 0.08) {
          petPos.x = clampedDest.x;
          petPos.z = clampedDest.z;
          return true;
        }
        const desiredYaw = Math.atan2(dx, dz);
        const turnDelta = Math.abs(shortestAngleDiff(petYaw, desiredYaw));
        if (
          cfg.energyStyle === 'zoomies' &&
          turnDelta > 0.65 &&
          particleCooldown <= 0 &&
          !reducedMotion
        ) {
          particleCooldown = 0.16;
          effects.spawnDust(petPos.x, petPos.y, petPos.z, -Math.sin(petYaw), -Math.cos(petYaw));
          if (playVocalCooldown <= 0) {
            playVocalCooldown = 2.6;
            retroAudio.playHappyYip(true);
            startVocalAnim('yip', 0.36);
          }
        }
        targetYaw = desiredYaw;
        const step = Math.min(dist, spd * dt);
        const nextPt = clampToOpenFloor(
          petPos.x + (dx / dist) * step,
          petPos.z + (dz / dist) * step,
        );
        petPos.x = nextPt.x;
        petPos.z = nextPt.z;
        retroAudio.playStep();
        return false;
      };

      // 6. Strict Single FSM Update (only ONE branch executes per frame)
      switch (fsmState) {
        case 'sleeping': {
          pantTimer = 0;
          if (sleepSubPhase === 'entering') {
            const nearBed = petPos.distanceTo(bedEdgeSpot) < 0.22 || petPos.y > 0.1;
            if (!nearBed) {
              stepToward(
                bedEdgeSpot.x,
                bedEdgeSpot.z,
                Math.max(1.3, getSpeed(cfg.energyStyle)),
              );
              stridePhase = elapsed * 10;
              strideAmp = 0.58;
              hopYTarget = Math.abs(Math.sin(elapsed * 10)) * 0.08;
            } else {
              petPos.lerp(room.bedSpot, Math.min(1, dt * 6));
              targetYaw = 0.85;
              hopYTarget = Math.max(0, (room.bedSpot.y - petPos.y) * 0.45);
              if (petPos.distanceTo(room.bedSpot) < 0.08) {
                petPos.copy(room.bedSpot);
                sleepSubPhase = 'curled';
                stateTimer = 6.5;
                emitStatus(lightsOff ? 'LIGHTS OFF · SLEEPING' : 'NAPPING IN BED');
              }
            }
          } else if (sleepSubPhase === 'curled') {
            petPos.lerp(room.bedSpot, Math.min(1, dt * 8));
            targetYaw = 0.85;
            legsTucked = true;
            hopYTarget = -0.14;
            headPitchTarget = 0.28;
            earPerkTarget = -0.22;
            tailWagSpeed = 1.2;
            tailWagAmp = 0.06;
            tailLift = -0.58;
            targetLidClose = sleepyBlinkTimer > 0 ? 0.34 : 1.0;

            const breath = reducedMotion ? 0 : Math.sin(elapsed * 2.2) * 0.038;
            scaleXTarget = 1 + breath;
            scaleYTarget = 1 - breath * 0.75;
            scaleZTarget = 1 + breath;

            snoreSoundCooldown -= dt;
            if (snoreSoundCooldown <= 0) {
              snoreSoundCooldown = 2.85;
              retroAudio.playSnore();
            }

            if (!reducedMotion && particleCooldown <= 0) {
              particleCooldown = 0.85;
              effects.spawnZ(petPos.x + 0.1, petPos.y + 0.72, petPos.z + 0.1);
            }

            if (!lightsOff) {
              stateTimer -= dt;
              if (stateTimer <= 0) {
                sleepSubPhase = 'exiting';
                stateTimer = 0.55;
              }
            }
          } else {
            petPos.lerp(bedEdgeSpot, Math.min(1, dt * 7));
            hopYTarget = Math.abs(Math.sin(elapsed * 9)) * 0.12;
            stateTimer -= dt;
            if (petPos.distanceTo(bedEdgeSpot) < 0.12 || stateTimer <= 0) {
              petPos.copy(bedEdgeSpot);
              transitionTo('idle', 1.2);
            }
          }
          break;
        }

        case 'petted': {
          const hop = Math.abs(Math.sin(elapsed * 9));
          hopYTarget = hop * 0.18;
          scaleXTarget = 1 + (1 - hop) * 0.08 - hop * 0.04;
          scaleYTarget = 1 - (1 - hop) * 0.08 + hop * 0.07;
          scaleZTarget = scaleXTarget;
          headRollTarget = Math.sin(elapsed * 7) * 0.28;
          earPerkTarget = 0.32;
          tailWagSpeed = 14;
          tailWagAmp = 0.52;
          targetLidClose = Math.sin(elapsed * 8) > 0.15 ? 0.86 : 0.0;
          stateTimer -= dt;
          if (stateTimer <= 0) {
            transitionTo('idle', 1.5);
          }
          break;
        }

        case 'eating': {
          if (eatSubPhase === 'approach') {
            const arrived = stepToward(
              room.bowlSpot.x,
              room.bowlSpot.z,
              Math.max(1.75, getSpeed(cfg.energyStyle)),
            );
            stridePhase = elapsed * 12;
            strideAmp = 0.65;
            hopYTarget = Math.abs(Math.sin(elapsed * 12)) * 0.08;
            tailWagSpeed = 9;
            if (arrived) {
              targetYaw = Math.atan2(1.95 - petPos.x, 1.95 - petPos.z);
              eatSubPhase = 'nibble';
              stateTimer = 3.2;
              emitStatus('EATING TREAT');
            }
          } else {
            pantTimer = 0;
            targetYaw = Math.atan2(1.95 - petPos.x, 1.95 - petPos.z);
            const nibble = Math.abs(Math.sin(elapsed * 10));
            if (stateTimer > 0.7) {
              headPitchTarget = 0.42 + nibble * 0.18;
              bodyPitchTarget = 0.15;
              hopYTarget = nibble * 0.04;
            } else {
              headPitchTarget = -0.1;
              hopYTarget = nibble * 0.22;
              earPerkTarget = 0.25;
            }
            tailWagSpeed = 11;
            tailWagAmp = 0.45;

            if (!reducedMotion && stateTimer > 0.7 && particleCooldown <= 0) {
              particleCooldown = 0.34;
              effects.spawnCrumb(1.95, 0.08, 1.95);
              retroAudio.playCrunch();
            }

            stateTimer -= dt;
            if (stateTimer <= 0) {
              treatsTimer = 0;
              room.treatGroup.visible = false;
              transitionTo('idle', 1.6);
              emitStatus('YUM!');
            }
          }
          break;
        }

        case 'playing': {
          if (ballTimer <= 0 || !effects.ballActive) {
            transitionTo('idle', 1.5);
            break;
          }
          pantTimer = 3.5;
          const chaseSpeed =
            cfg.energyStyle === 'zoomies'
              ? 3.45
              : cfg.energyStyle === 'balanced'
                ? 2.25
                : 1.45;
          const clampedBall = clampToOpenFloor(effects.ballPos.x, effects.ballPos.z);
          const dx = clampedBall.x - petPos.x;
          const dz = clampedBall.z - petPos.z;
          const dist = Math.hypot(dx, dz);

          if (playSubPhase === 'play_bow') {
            targetYaw = Math.atan2(dx, dz);
            targetPlayBow = 1;
            bodyPitchTarget = 0.32;
            headPitchTarget = -0.22;
            earPerkTarget = 0.38;
            tailLift = 0.2;
            if (playBowTimer <= 0 || dist <= 0.65) {
              playSubPhase = 'chase';
            }
          } else if (dist < 0.65 && effects.ballPos.y < 0.55 && ballNudgeCooldown <= 0) {
            ballNudgeCooldown = 0.52;
            effects.nudgeBall(petPos.x, petPos.z, cfg.energyStyle === 'zoomies');
            hopYTarget = 0.2;
            earPerkTarget = 0.34;
            if (playVocalCooldown <= 0) {
              playVocalCooldown = 1.6;
              if (Math.random() > 0.5) {
                retroAudio.playHappyYip(false);
                startVocalAnim('yip', 0.24);
              } else {
                retroAudio.playGrumble();
                startVocalAnim('grumble', 0.4);
              }
            }
          } else if (dist >= 0.35) {
            stepToward(clampedBall.x, clampedBall.z, chaseSpeed);
            const stepFreq = cfg.energyStyle === 'zoomies' ? 15 : 10.5;
            const gallop = Math.abs(Math.sin(elapsed * stepFreq));
            stridePhase = elapsed * stepFreq;
            strideAmp = 0.76;
            hopYTarget = gallop * (cfg.energyStyle === 'zoomies' ? 0.18 : 0.11);
          } else {
            targetYaw = Math.atan2(dx, dz);
          }

          tailWagSpeed = 14;
          tailWagAmp = 0.52;

          if (!reducedMotion && cfg.energyStyle === 'zoomies' && particleCooldown <= 0) {
            particleCooldown = 0.18;
            effects.spawnDust(petPos.x, petPos.y, petPos.z, -Math.sin(petYaw), -Math.cos(petYaw));
          }

          stateTimer -= dt;
          if (stateTimer <= 0) {
            ballTimer = 0;
            effects.hideBall();
            transitionTo('idle', 1.5);
          }
          break;
        }

        case 'walking': {
          if (walkSubPhase === 'loop') {
            pantTimer = 3.5;
            walkLoopPhase += dt * 1.45;
            const figX = 0.2 + Math.sin(walkLoopPhase) * 1.42;
            const figZ = 0.2 + Math.sin(walkLoopPhase * 2) * 0.85;
            const safePt = clampToOpenFloor(figX, figZ);
            stepToward(safePt.x, safePt.z, 2.55);

            stridePhase = elapsed * 14;
            strideAmp = 0.74;
            hopYTarget = Math.abs(Math.sin(elapsed * 14)) * 0.14;
            tailWagSpeed = 13;
            tailWagAmp = 0.48;
            earPerkTarget = 0.15 + Math.abs(Math.sin(elapsed * 12)) * 0.22;

            walkBarkCooldown -= dt;
            if (walkBarkCooldown <= 0) {
              walkBarkCooldown = 3.1;
              retroAudio.playBark();
              startVocalAnim('bark', 0.32);
            }

            if (!reducedMotion && particleCooldown <= 0) {
              particleCooldown = 0.24;
              effects.spawnDust(
                petPos.x,
                petPos.y,
                petPos.z,
                -Math.sin(petYaw),
                -Math.cos(petYaw),
              );
            }

            stateTimer -= dt;
            if (stateTimer <= 0) {
              transitionTo('idle', 1.5);
              emitStatus('WALK COMPLETE');
            }
          } else if (walkSubPhase === 'social_wait') {
            headRollTarget = 0.34;
            earPerkTarget = 0.25;
            stateTimer -= dt;
            if (stateTimer <= 0) {
              walkSubPhase = 'wander';
              stateTimer = 3.5;
            }
          } else if (walkSubPhase === 'social_retreat') {
            const backX = -Math.sin(targetYaw);
            const backZ = -Math.cos(targetYaw);
            const stepped = clampToOpenFloor(
              petPos.x + backX * 1.1 * dt,
              petPos.z + backZ * 1.1 * dt,
            );
            petPos.x = stepped.x;
            petPos.z = stepped.z;
            stridePhase = elapsed * 12;
            strideAmp = 0.42;
            hopYTarget = Math.abs(Math.sin(elapsed * 12)) * 0.12;
            earPerkTarget = -0.15;
            stateTimer -= dt;
            if (stateTimer <= 0) {
              walkSubPhase = 'wander';
              stateTimer = 3.5;
              emitStatus('WARMING UP');
            }
          } else {
            if (cfg.energyStyle === 'zoomies') pantTimer = 3.2;
            const spd =
              cfg.socialStyle === 'curious' && lastEmittedStatus === 'CURIOUS HEAD TILT'
                ? 1.05
                : getSpeed(cfg.energyStyle);
            const arrived = stepToward(targetPos.x, targetPos.z, spd);
            const stepFreq = cfg.energyStyle === 'zoomies' ? 15 : 9;
            stridePhase = elapsed * stepFreq;
            strideAmp = 0.68;
            hopYTarget =
              Math.abs(Math.sin(elapsed * stepFreq)) *
              (cfg.energyStyle === 'zoomies' ? 0.16 : 0.08);
            tailWagSpeed = cfg.energyStyle === 'zoomies' ? 12 : 7;

            if (!reducedMotion && cfg.energyStyle === 'zoomies' && particleCooldown <= 0) {
              particleCooldown = 0.2;
              effects.spawnDust(
                petPos.x,
                petPos.y,
                petPos.z,
                -Math.sin(petYaw),
                -Math.cos(petYaw),
              );
            }

            stateTimer -= dt;
            if (arrived || (stateTimer <= 0 && !lightsOff)) {
              transitionTo('idle', cfg.energyStyle === 'zoomies' ? 0.65 : 2.1);
            }
          }
          break;
        }

        case 'bathing': {
          if (bathSubPhase === 'bubbles') {
            targetYaw = 0.48;
            bodyRollTarget = Math.sin(elapsed * 4) * 0.04;
            tailWagSpeed = 8;
            tailWagAmp = 0.35;
            earPerkTarget = 0.16;
            targetLidClose = Math.sin(elapsed * 5.2) > 0.45 ? 0.9 : 0.0;

            if (!reducedMotion && particleCooldown <= 0) {
              particleCooldown = 0.18;
              effects.spawnBubble(petPos.x, petPos.y, petPos.z);
            }

            stateTimer -= dt;
            if (stateTimer <= 0) {
              bathSubPhase = 'shake';
              stateTimer = 1.05;
              particleCooldown = 0;
              retroAudio.playShakeSplash();
              emitStatus('SHAKE OFF!');
            }
          } else {
            pantTimer = 0;
            bodyRollTarget = Math.sin(elapsed * 44) * 0.4;
            headRollTarget = -Math.sin(elapsed * 44) * 0.48;
            earPerkTarget = Math.sin(elapsed * 44) * 0.45;
            hopYTarget = Math.abs(Math.sin(elapsed * 18)) * 0.09;
            targetLidClose = 1.0;
            tailWagSpeed = 18;
            tailWagAmp = 0.55;

            if (!reducedMotion && particleCooldown <= 0) {
              particleCooldown = 0.075;
              effects.spawnDroplet(petPos.x, petPos.y, petPos.z);
            }

            stateTimer -= dt;
            if (stateTimer <= 0) {
              transitionTo('idle', 1.6);
              emitStatus('SQUEAKY CLEAN!');
            }
          }
          break;
        }

        case 'barking': {
          stateTimer -= dt;
          if (stateTimer <= 0) {
            transitionTo('idle', 1.4);
          }
          break;
        }

        case 'idle':
        default: {
          const breathRate = activeMicroHabit === 'cozy_sigh' ? 2.0 : 2.8;
          const breathAmp = activeMicroHabit === 'cozy_sigh' ? 0.04 : 0.025;
          const breath = reducedMotion ? 0 : Math.sin(elapsed * breathRate) * breathAmp;
          scaleXTarget = 1 + breath;
          scaleYTarget = 1 - breath;
          scaleZTarget = 1 + breath;

          if (microHabitCooldown <= 0 && !reducedMotion && activeMicroHabit === 'none' && !activeQuirk) {
            const inst = evaluateInstinct({
              traits: {
                energyStyle: cfg.energyStyle,
                socialStyle: cfg.socialStyle,
                idleHabit: cfg.idleHabit,
              },
              period: currentPeriod,
              weather: weatherMode,
              lampOn,
              sleepLightsOff: lightsOff,
              localHour: new Date().getHours(),
              habitHistory: habitHistoryRef.current,
              idleSeconds: idleSecondsSinceAction,
              nowMs: Date.now(),
            });
            restlessnessBias = inst.restlessnessBias;
            curiosityBias = inst.curiosityBias;
            activeMicroHabit = inst.microHabit;
            microHabitTimer = 1.85;
            microHabitCooldown = (4.2 + Math.random() * 2.8) * inst.idleCadenceMultiplier;
            if (inst.gazeTarget) {
              instinctGazeTarget = inst.gazeTarget;
              instinctGazeTimer = 2.5;
            }
            if (inst.statusHint) {
              emitStatus(inst.statusHint);
            }
          }

          quirkTimer -= dt;
          if (quirkTimer <= 0 && !reducedMotion && activeMicroHabit === 'none') {
            quirkTimer = cfg.energyStyle === 'zoomies' ? 1.8 : 3.2;
            if (cfg.signatureQuirks.length > 0) {
              activeQuirk =
                cfg.signatureQuirks[Math.floor(Math.random() * cfg.signatureQuirks.length)];
              quirkDuration = 0.95;
            }
          }

          if (activeQuirk === 'head_tilt') {
            headRollTarget = 0.34;
            earPerkTarget = 0.22;
          } else if (activeQuirk === 'happy_spin') {
            targetYaw = normalizeAngle(targetYaw + dt * 11);
            hopYTarget = Math.abs(Math.sin(elapsed * 10)) * 0.14;
            earPerkTarget = 0.25;
          } else if (activeQuirk === 'tail_wag') {
            tailWagSpeed = 14;
            tailWagAmp = 0.55;
          } else if (activeQuirk === 'quick_bounce') {
            hopYTarget = Math.abs(Math.sin(elapsed * 11)) * 0.18;
            earPerkTarget = 0.2;
          } else if (activeMicroHabit === 'stretch') {
            targetPlayBow = 0.62;
            bodyPitchTarget = 0.24;
            headPitchTarget = -0.18;
            tailLift = 0.28;
            earPerkTarget = 0.22;
          } else if (activeMicroHabit === 'sniff_floor') {
            headPitchTarget = 0.44;
            headYawTarget = Math.sin(elapsed * 7.5) * 0.24;
            tailWagSpeed = 6.5;
          } else if (activeMicroHabit === 'ear_perk_scan') {
            earPerkTarget = 0.34;
            headYawTarget = Math.sin(elapsed * 2.1) * 0.26;
          } else if (activeMicroHabit === 'cozy_sigh') {
            targetLidClose = 0.56;
            earPerkTarget = -0.12;
            tailWagSpeed = 2.1;
            tailWagAmp = 0.12;
          } else if (activeMicroHabit === 'window_tilt') {
            headRollTarget = 0.26;
            earPerkTarget = 0.26;
          } else if (activeMicroHabit === 'lamp_gaze') {
            headPitchTarget = -0.12;
            targetLidClose = 0.24;
            tailWagSpeed = 5.6;
          } else if (activeMicroHabit === 'bowl_check') {
            earPerkTarget = 0.3;
            tailWagSpeed = 10;
            tailWagAmp = 0.38;
          } else if (activeMicroHabit === 'paw_shift') {
            hopYTarget = Math.abs(Math.sin(elapsed * 9)) * 0.06;
            bodyRollTarget = Math.sin(elapsed * 9) * 0.04;
            earPerkTarget = 0.2;
          } else if (activeMicroHabit === 'rain_shake') {
            headRollTarget = Math.sin(elapsed * 28) * 0.24;
            bodyRollTarget = Math.sin(elapsed * 28) * 0.14;
            earPerkTarget = 0.25;
          } else if (cfg.idleHabit === 'window_watch') {
            headPitchTarget = -0.14;
            headYawTarget = Math.sin(elapsed * 1.4) * 0.14;
          }

          stateTimer -= dt;
          if (stateTimer <= 0 && !reducedMotion) {
            pickNextIdleAction(cfg);
          }
          break;
        }
      }

      if (happyTimer > 0 && fsmState !== 'sleeping') {
        tailWagSpeed = Math.max(tailWagSpeed, 11);
        tailWagAmp = Math.max(tailWagAmp, 0.44);
        earPerkTarget = Math.max(earPerkTarget, 0.2);
      }

      // Subtle Head-Tracking toward ball, treats, recent tap, or room instinct fixture
      if (fsmState !== 'sleeping' && !(fsmState === 'idle' && activeQuirk === 'happy_spin')) {
        let lookPt: THREE.Vector3 | null = null;
        if (fsmState === 'playing' && effects.ballActive) lookPt = effects.ballPos;
        else if (fsmState === 'eating') lookPt = bowlTargetLook;
        else if (tapFocusTimer > 0 && fsmState === 'idle') lookPt = lastTapFocus;
        else if (instinctGazeTimer > 0 && instinctGazeTarget && fsmState === 'idle') {
          if (instinctGazeTarget === 'window') lookPt = windowTargetLook;
          else if (instinctGazeTarget === 'lamp') lookPt = lampTargetLook;
          else if (instinctGazeTarget === 'plant') lookPt = plantTargetLook;
          else if (instinctGazeTarget === 'poster') lookPt = posterTargetLook;
          else if (instinctGazeTarget === 'bed') lookPt = bedTargetLook;
          else if (instinctGazeTarget === 'bowl') lookPt = bowlTargetLook;
          else if (instinctGazeTarget === 'camera') lookPt = camera.position;
        }

        if (lookPt) {
          const desiredLookYaw = Math.atan2(lookPt.x - petPos.x, lookPt.z - petPos.z);
          headYawTarget = THREE.MathUtils.clamp(
            shortestAngleDiff(petYaw, desiredLookYaw),
            -0.52,
            0.52,
          );
        }
      }

      // Bed cushion soft squish while pet sleeps on it
      const isCurledSleeping = fsmState === 'sleeping' && sleepSubPhase === 'curled';
      room.bedCushionGroup.scale.y = THREE.MathUtils.damp(
        room.bedCushionGroup.scale.y,
        isCurledSleeping ? 0.68 : 1.0,
        8,
        dt,
      );

      // Mood bubble icon (zero stat bars!)
      if (fsmState === 'eating') {
        pet.setMoodIcon('treat');
      } else if (fsmState === 'playing' && ballTimer > 0) {
        pet.setMoodIcon('ball');
      } else {
        pet.setMoodIcon('none');
      }
      if (pet.moodBubbleGroup.visible) {
        pet.moodBubbleGroup.position.y = (1.36 + Math.sin(elapsed * 5) * 0.05) * petSizeScale;
        pet.moodBubbleGroup.rotation.y =
          Math.atan2(camera.position.x - petPos.x, camera.position.z - petPos.z) - petYaw;
      }

      // Ground height & open-floor containment (when not inside bed transition)
      if (fsmState !== 'sleeping') {
        const safePos = clampToOpenFloor(petPos.x, petPos.z);
        petPos.x = safePos.x;
        petPos.z = safePos.z;
        const rugOn = custom.decor.rug !== 'off';
        const groundY = getFloorHeightAt(petPos.x, petPos.z, rugOn);
        petPos.y = THREE.MathUtils.damp(petPos.y, groundY, 20, dt);
      }

      // Active Vocalization Facial & Body Animation Overrides (Sound Test + Action Cues)
      if (vocalAnimType && vocalAnimTimer > 0 && vocalAnimDuration > 0) {
        const elapsedVocal = vocalAnimDuration - vocalAnimTimer;
        if (vocalAnimType === 'bark') {
          targetJawOpen = elapsedVocal < 0.17 ? 0.42 : 0.04;
          if (elapsedVocal < 0.18) {
            headPitchTarget = Math.min(headPitchTarget, -0.17);
            hopYTarget = Math.max(hopYTarget, 0.07);
            earPerkTarget = Math.max(earPerkTarget, 0.28);
          }
        } else if (vocalAnimType === 'yip') {
          const firstTap = elapsedVocal < 0.12;
          const secondTap = elapsedVocal >= 0.135 && elapsedVocal < 0.27;
          targetJawOpen = firstTap || secondTap ? 0.34 : 0.03;
          headPitchTarget = Math.min(headPitchTarget, -0.12);
          earPerkTarget = Math.max(earPerkTarget, 0.36);
          tailWagSpeed = Math.max(tailWagSpeed, 14);
          tailWagAmp = Math.max(tailWagAmp, 0.48);
          if (fsmState === 'idle' || fsmState === 'barking') {
            hopYTarget = Math.max(hopYTarget, Math.abs(Math.sin(elapsedVocal * 22)) * 0.12);
          }
        } else if (vocalAnimType === 'grumble') {
          targetJawOpen = 0.16 + Math.sin(elapsedVocal * 42) * 0.04;
          bodyRollTarget += Math.sin(elapsedVocal * 45) * 0.03;
          const grumbleWave = Math.sin((vocalAnimTimer / vocalAnimDuration) * Math.PI) * 0.72;
          targetPlayBow = Math.max(targetPlayBow, grumbleWave);
          bodyPitchTarget = Math.max(bodyPitchTarget, 0.24 * grumbleWave);
          earPerkTarget = Math.max(earPerkTarget, 0.24);
        } else if (vocalAnimType === 'pant') {
          targetJawOpen = 0.22 + Math.abs(Math.sin(elapsed * 9.5)) * 0.14;
        } else if (vocalAnimType === 'whine') {
          targetJawOpen = 0.13;
          headRollTarget = headRollTarget === 0 ? 0.22 : headRollTarget;
          earPerkTarget = Math.min(earPerkTarget, -0.14);
        } else if (vocalAnimType === 'snore') {
          const snoreWave = Math.sin((elapsedVocal / vocalAnimDuration) * Math.PI);
          scaleXTarget += snoreWave * 0.055;
          scaleYTarget -= snoreWave * 0.035;
          scaleZTarget += snoreWave * 0.055;
          targetLidClose = Math.max(targetLidClose, 0.92);
        }
      }

      // 7. Smoothly Damped Articulated Transforms (never snaps or fights on state change)
      petYaw = normalizeAngle(petYaw + shortestAngleDiff(petYaw, targetYaw) * (1 - Math.exp(-11 * dt)));
      pet.rootGroup.position.copy(petPos);
      pet.rootGroup.rotation.y = petYaw;

      hopY = THREE.MathUtils.damp(hopY, hopYTarget, 22, dt);
      scaleX = THREE.MathUtils.damp(scaleX, scaleXTarget, 16, dt);
      scaleY = THREE.MathUtils.damp(scaleY, scaleYTarget, 16, dt);
      scaleZ = THREE.MathUtils.damp(scaleZ, scaleZTarget, 16, dt);
      petSizeScale = THREE.MathUtils.damp(petSizeScale, pet.getSizeScale(), 12, dt);

      if (!reducedMotion && !isCurledSleeping && prevHopY > 0.11 && hopY <= 0.025) {
        effects.spawnDust(petPos.x, petPos.y, petPos.z, 0, 0);
      }
      prevHopY = hopY;

      pet.scaleGroup.position.y = hopY * petSizeScale;
      pet.scaleGroup.scale.set(
        scaleX * petSizeScale,
        scaleY * petSizeScale,
        scaleZ * petSizeScale,
      );

      const shadowScale = Math.max(0.65, 1 - Math.max(0, hopY) * 1.4) * petSizeScale;
      pet.shadowMesh.scale.set(shadowScale, shadowScale, 1);
      pet.shadowMesh.visible = !isCurledSleeping;

      playBowAmount = THREE.MathUtils.damp(playBowAmount, targetPlayBow, 14, dt);

      // Articulated 2-segment legs (hip + knee bend, play-bow crouch, tucked nap)
      if (legsTucked) {
        pet.legFL.hip.rotation.x = THREE.MathUtils.damp(pet.legFL.hip.rotation.x, -1.22, 16, dt);
        pet.legFL.knee.rotation.x = THREE.MathUtils.damp(pet.legFL.knee.rotation.x, -0.25, 16, dt);
        pet.legFR.hip.rotation.x = THREE.MathUtils.damp(pet.legFR.hip.rotation.x, -1.22, 16, dt);
        pet.legFR.knee.rotation.x = THREE.MathUtils.damp(pet.legFR.knee.rotation.x, -0.25, 16, dt);
        pet.legBL.hip.rotation.x = THREE.MathUtils.damp(pet.legBL.hip.rotation.x, 1.22, 16, dt);
        pet.legBL.knee.rotation.x = THREE.MathUtils.damp(pet.legBL.knee.rotation.x, 0.25, 16, dt);
        pet.legBR.hip.rotation.x = THREE.MathUtils.damp(pet.legBR.hip.rotation.x, 1.22, 16, dt);
        pet.legBR.knee.rotation.x = THREE.MathUtils.damp(pet.legBR.knee.rotation.x, 0.25, 16, dt);
      } else {
        const flStride = Math.sin(stridePhase) * strideAmp;
        const frStride = -flStride;
        const blStride = frStride;
        const brStride = flStride;

        const flHip = THREE.MathUtils.lerp(flStride, -0.92, playBowAmount);
        const frHip = THREE.MathUtils.lerp(frStride, -0.92, playBowAmount);
        const flKnee = THREE.MathUtils.lerp(Math.max(0, -flStride) * 0.72, 0.92, playBowAmount);
        const frKnee = THREE.MathUtils.lerp(Math.max(0, -frStride) * 0.72, 0.92, playBowAmount);

        pet.legFL.hip.rotation.x = THREE.MathUtils.damp(pet.legFL.hip.rotation.x, flHip, 22, dt);
        pet.legFL.knee.rotation.x = THREE.MathUtils.damp(pet.legFL.knee.rotation.x, flKnee, 22, dt);
        pet.legFR.hip.rotation.x = THREE.MathUtils.damp(pet.legFR.hip.rotation.x, frHip, 22, dt);
        pet.legFR.knee.rotation.x = THREE.MathUtils.damp(pet.legFR.knee.rotation.x, frKnee, 22, dt);
        pet.legBL.hip.rotation.x = THREE.MathUtils.damp(pet.legBL.hip.rotation.x, blStride, 22, dt);
        pet.legBL.knee.rotation.x = THREE.MathUtils.damp(
          pet.legBL.knee.rotation.x,
          Math.max(0, -blStride) * 0.65,
          22,
          dt,
        );
        pet.legBR.hip.rotation.x = THREE.MathUtils.damp(pet.legBR.hip.rotation.x, brStride, 22, dt);
        pet.legBR.knee.rotation.x = THREE.MathUtils.damp(
          pet.legBR.knee.rotation.x,
          Math.max(0, -brStride) * 0.65,
          22,
          dt,
        );
      }

      const walkActive = fsmState === 'walking' && walkSubPhase === 'loop';
      const bathActive = fsmState === 'bathing';
      if (walkActive !== lastWalkActive || bathActive !== lastBathActive) {
        lastWalkActive = walkActive;
        lastBathActive = bathActive;
        onActiveActionRef.current?.({ walk: walkActive, bath: bathActive });
      }

      // Layered body pitch/roll & swinging gold collar tag
      bodyPitch = THREE.MathUtils.damp(bodyPitch, bodyPitchTarget, 14, dt);
      pet.bodyGroup.rotation.x = bodyPitch;
      pet.bodyGroup.rotation.z = THREE.MathUtils.damp(pet.bodyGroup.rotation.z, bodyRollTarget, 18, dt);

      const motionEnergy = Math.min(
        1,
        strideAmp + Math.abs(hopY) * 2.5 + Math.abs(pet.bodyGroup.rotation.z) * 1.6,
      );
      pet.collarTagPivot.rotation.z =
        Math.sin(elapsed * 14) * (0.04 + motionEnergy * 0.32) + pet.bodyGroup.rotation.z * 0.7;
      pet.collarTagPivot.rotation.x =
        -0.08 - Math.abs(hopY) * 1.3 - Math.max(0, bodyPitch) * 0.7;

      // Head pose (drops gently into play bow while keeping eyes up on the ball)
      pet.headGroup.position.y = 0.51 - playBowAmount * 0.085;
      pet.headGroup.rotation.x = THREE.MathUtils.damp(pet.headGroup.rotation.x, headPitchTarget, 12, dt);
      pet.headGroup.rotation.z = THREE.MathUtils.damp(pet.headGroup.rotation.z, headRollTarget, 12, dt);
      pet.headGroup.rotation.y = THREE.MathUtils.damp(pet.headGroup.rotation.y, headYawTarget, 10, dt);

      // 2-segment ears (adapts cleanly to floppy, pointy, or long ear styles)
      const leftTwitch = earTwitchTimer <= 0 && earTwitchSide === 'left' ? 0.32 : 0;
      const rightTwitch = earTwitchTimer <= 0 && earTwitchSide === 'right' ? 0.32 : 0;
      const runBounce = strideAmp * Math.sin(stridePhase * 2) * 0.14;
      const earStyle = pet.getEarStyle();
      const baseEarOut = earStyle === 'pointy' ? 0.07 : earStyle === 'long' ? 0.28 : 0.24;
      const tipRest = earStyle === 'pointy' ? 0.02 : earStyle === 'long' ? 0.21 : 0.16;
      const bounceMul = earStyle === 'pointy' ? 0.35 : 0.9;

      const targetLeftEarBaseZ = -baseEarOut - (earPerkTarget + leftTwitch) * 0.38 - runBounce;
      const targetRightEarBaseZ = baseEarOut + (earPerkTarget + rightTwitch) * 0.38 + runBounce;
      const targetLeftEarTipZ =
        tipRest +
        Math.abs(hopY) * bounceMul -
        pet.headGroup.rotation.z * 0.32 -
        pet.bodyGroup.rotation.z * 0.45;
      const targetRightEarTipZ =
        -tipRest -
        Math.abs(hopY) * bounceMul -
        pet.headGroup.rotation.z * 0.32 -
        pet.bodyGroup.rotation.z * 0.45;

      leftEarBaseZ = THREE.MathUtils.damp(leftEarBaseZ, targetLeftEarBaseZ, 16, dt);
      rightEarBaseZ = THREE.MathUtils.damp(rightEarBaseZ, targetRightEarBaseZ, 16, dt);
      leftEarTipZ = THREE.MathUtils.damp(leftEarTipZ, targetLeftEarTipZ, 14, dt);
      rightEarTipZ = THREE.MathUtils.damp(rightEarTipZ, targetRightEarTipZ, 14, dt);

      pet.leftEarBasePivot.rotation.z = leftEarBaseZ;
      pet.rightEarBasePivot.rotation.z = rightEarBaseZ;
      pet.leftEarBasePivot.rotation.x = Math.max(-0.2, (earPerkTarget + leftTwitch) * 0.35);
      pet.rightEarBasePivot.rotation.x = Math.max(-0.2, (earPerkTarget + rightTwitch) * 0.35);
      pet.leftEarTipPivot.rotation.z = leftEarTipZ;
      pet.rightEarTipPivot.rotation.z = rightEarTipZ;

      // 3-segment curved wagging tail (propagating S-arc wave)
      pet.tailBasePivot.rotation.z = Math.sin(elapsed * tailWagSpeed) * tailWagAmp;
      pet.tailBasePivot.rotation.x =
        -0.25 + tailLift + Math.cos(elapsed * tailWagSpeed * 0.5) * 0.08;
      pet.tailMidPivot.rotation.z = Math.sin(elapsed * tailWagSpeed - 0.7) * tailWagAmp * 0.9;
      pet.tailTipPivot.rotation.z = Math.sin(elapsed * tailWagSpeed - 1.4) * tailWagAmp * 0.95;

      // Smooth movable eyelids
      lidClose = THREE.MathUtils.damp(lidClose, targetLidClose, 26, dt);
      const lidScaleY = 0.08 + lidClose * 0.97;
      pet.leftEyelid.scale.y = lidScaleY;
      pet.rightEyelid.scale.y = lidScaleY;

      // Expressive mood eyebrows
      let targetLeftBrowY = 0.315;
      let targetRightBrowY = 0.315;
      let targetLeftBrowRotZ = 0;
      let targetRightBrowRotZ = 0;
      if (vocalAnimType === 'whine') {
        targetLeftBrowY = 0.296;
        targetRightBrowY = 0.296;
        targetLeftBrowRotZ = 0.26;
        targetRightBrowRotZ = -0.26;
      } else if (
        (fsmState === 'walking' && walkSubPhase === 'social_wait') ||
        (fsmState === 'idle' && activeQuirk === 'head_tilt')
      ) {
        targetLeftBrowY = 0.339;
        targetRightBrowY = 0.307;
        targetLeftBrowRotZ = -0.16;
        targetRightBrowRotZ = 0.14;
      } else if (
        fsmState === 'petted' ||
        fsmState === 'playing' ||
        fsmState === 'eating' ||
        (fsmState === 'walking' && walkSubPhase === 'loop') ||
        happyTimer > 0
      ) {
        targetLeftBrowY = 0.336;
        targetRightBrowY = 0.336;
        targetLeftBrowRotZ = -0.14;
        targetRightBrowRotZ = 0.14;
      } else if (fsmState === 'bathing' && bathSubPhase === 'shake') {
        targetLeftBrowY = 0.294;
        targetRightBrowY = 0.294;
        targetLeftBrowRotZ = -0.22;
        targetRightBrowRotZ = 0.22;
      } else if (fsmState === 'sleeping' || (fsmState === 'bathing' && bathSubPhase === 'bubbles')) {
        targetLeftBrowY = 0.298;
        targetRightBrowY = 0.298;
        targetLeftBrowRotZ = 0.16;
        targetRightBrowRotZ = -0.16;
      }

      leftBrowY = THREE.MathUtils.damp(leftBrowY, targetLeftBrowY, 12, dt);
      rightBrowY = THREE.MathUtils.damp(rightBrowY, targetRightBrowY, 12, dt);
      leftBrowRotZ = THREE.MathUtils.damp(leftBrowRotZ, targetLeftBrowRotZ, 12, dt);
      rightBrowRotZ = THREE.MathUtils.damp(rightBrowRotZ, targetRightBrowRotZ, 12, dt);

      pet.leftBrow.position.y = leftBrowY;
      pet.rightBrow.position.y = rightBrowY;
      pet.leftBrow.rotation.z = leftBrowRotZ;
      pet.rightBrow.rotation.z = rightBrowRotZ;

      // Tiny panting pink tongue + rhythmic breath puffs + articulated jaw
      const shouldPant =
        pantTimer > 0 &&
        fsmState !== 'eating' &&
        fsmState !== 'sleeping' &&
        !(fsmState === 'bathing' && bathSubPhase === 'shake');
      tongueExtend = THREE.MathUtils.damp(tongueExtend, shouldPant ? 1 : 0, 12, dt);
      if (tongueExtend > 0.08) {
        pet.tonguePivot.visible = true;
        pet.tonguePivot.scale.y =
          tongueExtend * (0.68 + Math.abs(Math.sin(elapsed * 9.5)) * 0.36);
        pet.tonguePivot.rotation.x = 0.14 + Math.sin(elapsed * 9.5) * 0.08;
        targetJawOpen = Math.max(targetJawOpen, 0.2 + Math.abs(Math.sin(elapsed * 9.5)) * 0.12);
        if (pantSoundCooldown <= 0 && !vocalAnimType) {
          pantSoundCooldown = 1.15;
          retroAudio.playPant(3);
        }
      } else {
        pet.tonguePivot.visible = false;
      }

      jawAngle = THREE.MathUtils.damp(jawAngle, targetJawOpen, 28, dt);
      pet.jawPivot.rotation.x = jawAngle;
      }

      // 8. Smooth Camera Transition (Reset / Avatar Focus & Restore)
      if (camAnimating) {
        const camLambda = 8;
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          camGoalPos.x,
          camLambda,
          dt,
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          camGoalPos.y,
          camLambda,
          dt,
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          camGoalPos.z,
          camLambda,
          dt,
        );
        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          camGoalTarget.x,
          camLambda,
          dt,
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          camGoalTarget.y,
          camLambda,
          dt,
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          camGoalTarget.z,
          camLambda,
          dt,
        );
        if (
          camera.position.distanceTo(camGoalPos) < 0.03 &&
          controls.target.distanceTo(camGoalTarget) < 0.02
        ) {
          camera.position.copy(camGoalPos);
          controls.target.copy(camGoalTarget);
          camAnimating = false;
          if (restoreDefaultLimitsOnArrive) {
            restoreDefaultLimitsOnArrive = false;
            hasSavedPreFocus = false;
            applyDefaultOrbitLimits();
          }
        }
      }

      effects.update(dt);
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      controls.removeEventListener('start', handleControlsStart);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('dblclick', handleDblClick);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('blur', handleWindowBlur);
      itemsDisposed = true;
      syncPlacedItemsRef.current = null;
      syncHumanAvatarRef.current = null;
      syncAvatarFocusRef.current = null;
      human = null;
      for (const built of builtItemsMap.values()) {
        placedItemsGroup.remove(built.object);
        built.dispose();
      }
      builtItemsMap.clear();
      pendingItemIds.clear();
      controls.dispose();
      tracker.disposeAll();
      envRT.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [roomKey, showPet, roomColorOverrides]);

  return (
    <div ref={mountRef} className="w-full h-full relative overflow-hidden bg-[#1b2133]">
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#f6f2e8] p-4 text-center">
          <p className="font-pixel-display text-[10px] text-[#1d1b18] leading-relaxed">
            3D VIEWPORT PAUSED — RELOAD TO RESTORE WEBGL
          </p>
        </div>
      )}
    </div>
  );
};
