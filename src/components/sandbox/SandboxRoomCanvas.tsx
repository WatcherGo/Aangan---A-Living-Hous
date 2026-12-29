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
import {
  CharacterPose,
  HumanAppearanceTraits,
  RoomCharacter,
  RoomColorOverrides,
} from '../../types/family';
import { ItemSpot, PlacedRoomItem, ShelfObjectKind } from '../../types/itemCapture';
import {
  DEFAULT_HOUSE_PET,
  EnergyStyle,
  HousePet,
  IdleHabit,
  SocialStyle,
} from '../../types/pet';
import { buildVoxelHuman, VoxelHumanRefs } from './voxel/voxelHumanBuilder';
import { buildVoxelItemMesh } from './voxel/voxelItemBuilder';
import {
  buildFlatShelfCutoutMesh,
  buildShelfKeepsakeMesh,
  buildWallFramePhotoMesh,
} from './voxel/voxelMemoryMeshes';
import { buildModelGroup } from './voxel/voxelModelBuilder';
import {
  claimSingleWebGLRenderer,
  createVoxelResourceTracker,
  getTargetPixelRatio,
  isPhoneDevice,
  isSoftwareWebGlRenderer,
  releaseAndDisposeRenderer,
} from './voxel/voxelMaterials';
import { clampDeltaTime, shortestAngleDiff } from './voxel/voxelMath';
import { TvSlideEntry } from './voxel/voxelTvScreen';
import {
  createMultiPetSimulation,
  MultiPetActionType,
} from './voxel/voxelMultiPetSim';
import { createVoxelEffects } from './voxel/voxelParticles';
import {
  makeShelfSlotKey,
  SHELF_FOCUS_Y,
  SHELF_ORIGIN_X,
  SHELF_ORIGIN_Z,
} from './voxel/voxelDisplayShelf';
import { clampToOpenFloor, FLOOR_TOP_Y, getFloorHeightAt } from './voxel/voxelRoomBounds';
import { buildVoxelRoom } from './voxel/voxelRoomBuilder';
import { CourtyardBackdrop, CourtyardMood } from './CourtyardBackdrop';

export type QuirkId = 'head_tilt' | 'happy_spin' | 'tail_wag' | 'quick_bounce';
export type WeatherMode = 'clear' | 'rain' | 'night';

export interface SandboxBehaviorConfig {
  energyStyle: EnergyStyle;
  socialStyle: SocialStyle;
  idleHabit: IdleHabit;
  signatureQuirks: QuirkId[];
}

export interface MultiPetActionEvent {
  petId: string;
  type: MultiPetActionType;
  nonce: number;
}

export interface TourRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface RoomTourTargets {
  character: TourRect | null;
  pet: TourRect | null;
  telephone: TourRect | null;
}

interface SandboxRoomCanvasProps {
  roomKey?: string;
  showPet?: boolean;
  roomColorOverrides?: RoomColorOverrides;
  memberAvatarTraits?: HumanAppearanceTraits | null;
  avatarFocus?: boolean;
  roomCharacters?: RoomCharacter[];
  claimedMemberId?: string | null;
  onMoveClaimedCharacter?: (x: number, z: number) => void;
  selectedMemberId?: string | null;
  onSelectOtherMember?: (memberId: string | null) => void;
  memberWaveEvent?: { memberId: string; nonce: number } | null;
  bubbleElementsRef?: React.MutableRefObject<Map<string, HTMLButtonElement>>;
  nameElementsRef?: React.MutableRefObject<Map<string, HTMLDivElement>>;
  pets?: HousePet[];
  selectedPetId?: string | null;
  petActionEvent?: MultiPetActionEvent | null;
  onSelectPet?: (petId: string | null) => void;
  behavior?: SandboxBehaviorConfig;
  customization?: PetSandboxCustomization;
  habitHistory?: PetHabitHistory | null;
  resetViewNonce?: number;
  onStatusChange?: (status: string) => void;
  onWeatherChange?: (weather: WeatherMode) => void;
  onToggleLampFromRoom?: () => void;
  onCycleWeatherFromRoom?: () => void;
  onOpenPhone?: () => void;
  onHabitEvent?: (
    action: HabitActionType,
    period: HabitPeriod,
    weather: WeatherMode,
    lampOn: boolean,
  ) => void;
  placedItems?: PlacedRoomItem[];
  placementActive?: boolean;
  placementSpot?: ItemSpot | null;
  onPlaceOnFloor?: (x: number, y: number, z: number, slotId?: string) => void;
  onSelectPlacedItem?: (itemId: string) => void;
  onFocusChange?: (label: string | null) => void;
  phoneHasUnheard?: boolean;
  phoneRingingActive?: boolean;
  phoneHintElementRef?: React.MutableRefObject<HTMLElement | null>;
  tvSlides?: TvSlideEntry[];
  tvSlideshowActive?: boolean;
  onToggleTvSlideshow?: () => void;
  tvHintElementRef?: React.MutableRefObject<HTMLButtonElement | null>;
  radioPlaying?: boolean;
  onToggleRadio?: () => void;
  radioHintElementRef?: React.MutableRefObject<HTMLButtonElement | null>;
  tourPaused?: boolean;
  tourTargetsActive?: boolean;
  onTourTargetsChange?: (targets: RoomTourTargets) => void;
  onViewportUnavailableChange?: (unavailable: boolean) => void;
  isDemo?: boolean;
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

const DEFAULT_CAMERA_POS = new THREE.Vector3(6.8, 5.4, 6.8);
const DEFAULT_CAMERA_TARGET = new THREE.Vector3(-0.08, 0.72, -0.08);
const AVATAR_FOCUS_DIR = new THREE.Vector3(0.64, 0.35, 0.68).normalize();
const DEFAULT_PETS_LIST: HousePet[] = [DEFAULT_HOUSE_PET];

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

function resolveCourtyardMood(
  timeLighting: PetSandboxCustomization['house']['timeLighting'],
  windowWeather: PetSandboxCustomization['house']['windowWeather'],
): CourtyardMood {
  const activePeriod: DayPeriod =
    timeLighting === 'auto'
      ? getDayPeriod()
      : timeLighting === 'day'
        ? 'afternoon'
        : timeLighting;
  const weather: WeatherMode =
    windowWeather === 'auto'
      ? activePeriod === 'night'
        ? 'night'
        : 'clear'
      : windowWeather;
  if (weather === 'rain') return 'rain';
  if (weather === 'night') return 'night';
  return activePeriod;
}

export const SandboxRoomCanvas: React.FC<SandboxRoomCanvasProps> = ({
  roomKey = 'living-room',
  showPet = true,
  roomColorOverrides,
  memberAvatarTraits = null,
  avatarFocus = false,
  roomCharacters = [],
  claimedMemberId = null,
  onMoveClaimedCharacter,
  selectedMemberId = null,
  onSelectOtherMember,
  memberWaveEvent = null,
  bubbleElementsRef,
  nameElementsRef,
  pets = DEFAULT_PETS_LIST,
  selectedPetId = null,
  petActionEvent = null,
  onSelectPet,
  customization = DEFAULT_CUSTOMIZATION,
  habitHistory = null,
  resetViewNonce = 0,
  onStatusChange,
  onWeatherChange,
  onToggleLampFromRoom,
  onCycleWeatherFromRoom,
  onOpenPhone,
  onHabitEvent,
  placedItems = [],
  placementActive = false,
  placementSpot = null,
  onPlaceOnFloor,
  onSelectPlacedItem,
  onFocusChange,
  phoneHasUnheard = false,
  phoneRingingActive = false,
  phoneHintElementRef,
  tvSlides = [],
  tvSlideshowActive = false,
  onToggleTvSlideshow,
  tvHintElementRef,
  radioPlaying = false,
  onToggleRadio,
  radioHintElementRef,
  tourPaused = false,
  tourTargetsActive = false,
  onTourTargetsChange,
  onViewportUnavailableChange,
  isDemo = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [backdropMood, setBackdropMood] = useState<CourtyardMood>(() =>
    resolveCourtyardMood(
      customization.house.timeLighting,
      customization.house.windowWeather,
    ),
  );

  useEffect(() => {
    setBackdropMood(
      resolveCourtyardMood(
        customization.house.timeLighting,
        customization.house.windowWeather,
      ),
    );
  }, [customization.house.timeLighting, customization.house.windowWeather]);

  const roomColorKey = roomColorOverrides
    ? [
        roomColorOverrides.wall,
        roomColorOverrides.wallCap,
        roomColorOverrides.rugBorder,
        roomColorOverrides.rugCenter,
        roomColorOverrides.rugSolid,
        roomColorOverrides.rugCheckerAlt,
      ].join('|')
    : '';
  const roomColorOverridesRef = useRef<RoomColorOverrides | undefined>(roomColorOverrides);
  roomColorOverridesRef.current = roomColorOverrides;

  const habitHistoryRef = useRef<PetHabitHistory | null>(habitHistory);
  habitHistoryRef.current = habitHistory;

  const customizationRef = useRef<PetSandboxCustomization>(customization);
  const customDirtyRef = useRef<boolean>(true);
  useEffect(() => {
    customizationRef.current = customization;
    customDirtyRef.current = true;
  }, [customization]);

  const petsRef = useRef<HousePet[]>(pets);
  const petsDirtyRef = useRef<boolean>(true);
  useEffect(() => {
    petsRef.current = pets;
    petsDirtyRef.current = true;
  }, [pets]);

  const selectedPetIdRef = useRef<string | null>(selectedPetId);
  selectedPetIdRef.current = selectedPetId;

  const onSelectPetRef = useRef(onSelectPet);
  onSelectPetRef.current = onSelectPet;

  const onStatusRef = useRef(onStatusChange);
  onStatusRef.current = onStatusChange;

  const onWeatherRef = useRef(onWeatherChange);
  onWeatherRef.current = onWeatherChange;

  const onToggleLampFromRoomRef = useRef(onToggleLampFromRoom);
  onToggleLampFromRoomRef.current = onToggleLampFromRoom;

  const onCycleWeatherFromRoomRef = useRef(onCycleWeatherFromRoom);
  onCycleWeatherFromRoomRef.current = onCycleWeatherFromRoom;

  const onHabitEventRef = useRef(onHabitEvent);
  onHabitEventRef.current = onHabitEvent;

  const placedItemsRef = useRef<PlacedRoomItem[]>(placedItems);
  placedItemsRef.current = placedItems;

  const isDemoRef = useRef<boolean>(isDemo);
  isDemoRef.current = isDemo;

  const placementActiveRef = useRef<boolean>(placementActive);
  placementActiveRef.current = placementActive;

  const placementSpotRef = useRef<ItemSpot | null>(placementSpot);
  placementSpotRef.current = placementSpot;

  const onPlaceOnFloorRef = useRef(onPlaceOnFloor);
  onPlaceOnFloorRef.current = onPlaceOnFloor;

  const onSelectPlacedItemRef = useRef(onSelectPlacedItem);
  onSelectPlacedItemRef.current = onSelectPlacedItem;

  const onFocusChangeRef = useRef(onFocusChange);
  onFocusChangeRef.current = onFocusChange;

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

  const roomCharactersRef = useRef<RoomCharacter[]>(roomCharacters);
  const roomCharactersDirtyRef = useRef<boolean>(true);
  useEffect(() => {
    roomCharactersRef.current = roomCharacters;
    roomCharactersDirtyRef.current = true;
  }, [roomCharacters]);

  const claimedMemberIdRef = useRef<string | null>(claimedMemberId);
  useEffect(() => {
    claimedMemberIdRef.current = claimedMemberId;
    roomCharactersDirtyRef.current = true;
  }, [claimedMemberId]);

  const onMoveClaimedCharacterRef = useRef(onMoveClaimedCharacter);
  onMoveClaimedCharacterRef.current = onMoveClaimedCharacter;

  const selectedMemberIdRef = useRef<string | null>(selectedMemberId);
  selectedMemberIdRef.current = selectedMemberId;

  const onSelectOtherMemberRef = useRef(onSelectOtherMember);
  onSelectOtherMemberRef.current = onSelectOtherMember;

  const bubbleElementsRefRef = useRef(bubbleElementsRef);
  bubbleElementsRefRef.current = bubbleElementsRef;

  const nameElementsRefRef = useRef(nameElementsRef);
  nameElementsRefRef.current = nameElementsRef;

  const phoneHasUnheardRef = useRef(phoneHasUnheard);
  phoneHasUnheardRef.current = phoneHasUnheard;

  const phoneRingingActiveRef = useRef(phoneRingingActive);
  phoneRingingActiveRef.current = phoneRingingActive;

  const phoneHintElementRefRef = useRef(phoneHintElementRef);
  phoneHintElementRefRef.current = phoneHintElementRef;

  const tvSlidesRef = useRef<TvSlideEntry[]>(tvSlides);
  tvSlidesRef.current = tvSlides;

  const tvSlideshowActiveRef = useRef<boolean>(tvSlideshowActive);
  tvSlideshowActiveRef.current = tvSlideshowActive;

  const onToggleTvSlideshowRef = useRef(onToggleTvSlideshow);
  onToggleTvSlideshowRef.current = onToggleTvSlideshow;

  const tvHintElementRefRef = useRef(tvHintElementRef);
  tvHintElementRefRef.current = tvHintElementRef;

  const radioPlayingRef = useRef<boolean>(radioPlaying);
  radioPlayingRef.current = radioPlaying;

  const onToggleRadioRef = useRef(onToggleRadio);
  onToggleRadioRef.current = onToggleRadio;

  const radioHintElementRefRef = useRef(radioHintElementRef);
  radioHintElementRefRef.current = radioHintElementRef;

  const syncTvSlideshowRef = useRef<((active: boolean, slides: TvSlideEntry[]) => void) | null>(
    null,
  );
  useEffect(() => {
    syncTvSlideshowRef.current?.(tvSlideshowActive, tvSlides);
  }, [tvSlideshowActive, tvSlides]);

  const onOpenPhoneRef = useRef(onOpenPhone);
  onOpenPhoneRef.current = onOpenPhone;

  const tourPausedRef = useRef(tourPaused);
  tourPausedRef.current = tourPaused;

  const tourTargetsActiveRef = useRef(tourTargetsActive);
  tourTargetsActiveRef.current = tourTargetsActive;

  const onTourTargetsChangeRef = useRef(onTourTargetsChange);
  onTourTargetsChangeRef.current = onTourTargetsChange;

  const onViewportUnavailableChangeRef = useRef(onViewportUnavailableChange);
  onViewportUnavailableChangeRef.current = onViewportUnavailableChange;

  useEffect(() => {
    onViewportUnavailableChangeRef.current?.(contextLost);
  }, [contextLost]);

  const commandQueueRef = useRef<{
    petActions: { petId: string; type: MultiPetActionType }[];
    memberWaves: string[];
    resetCamera?: boolean;
  }>({ petActions: [], memberWaves: [] });

  const lastPetActionNonceRef = useRef<number>(0);
  const lastMemberWaveNonceRef = useRef<number>(0);
  const lastResetNonceRef = useRef<number>(0);

  useEffect(() => {
    if (petActionEvent && petActionEvent.nonce !== lastPetActionNonceRef.current) {
      lastPetActionNonceRef.current = petActionEvent.nonce;
      commandQueueRef.current.petActions.push({
        petId: petActionEvent.petId,
        type: petActionEvent.type,
      });
    }
  }, [petActionEvent]);

  useEffect(() => {
    if (memberWaveEvent && memberWaveEvent.nonce !== lastMemberWaveNonceRef.current) {
      lastMemberWaveNonceRef.current = memberWaveEvent.nonce;
      commandQueueRef.current.memberWaves.push(memberWaveEvent.memberId);
    }
  }, [memberWaveEvent]);

  useEffect(() => {
    if (resetViewNonce !== lastResetNonceRef.current) {
      lastResetNonceRef.current = resetViewNonce;
      commandQueueRef.current.resetCamera = true;
    }
  }, [resetViewNonce]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const overrides = roomColorOverridesRef.current;
    const isLivingRoom = !overrides;
    const isSoftwareGl = isSoftwareWebGlRenderer();
    const isPhone = isPhoneDevice();
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: isPhone ? 'default' : 'high-performance',
      });
    } catch {
      setContextLost(true);
      onViewportUnavailableChangeRef.current?.(true);
      return;
    }

    claimSingleWebGLRenderer(renderer);
    setContextLost(false);
    onViewportUnavailableChangeRef.current?.(false);

    const initW = Math.max(container.clientWidth, 1);
    const initH = Math.max(container.clientHeight, 1);
    renderer.setPixelRatio(getTargetPixelRatio(isSoftwareGl, isPhone));
    renderer.setSize(initW, initH);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = isPhone ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.domElement.className =
      'w-full h-full block touch-none outline-none cursor-grab active:cursor-grabbing';
    renderer.domElement.style.imageRendering = 'auto';
    renderer.domElement.setAttribute(
      'aria-label',
      showPet ? 'Interactive 3D voxel pet diorama' : 'Interactive 3D voxel room',
    );
    container.appendChild(renderer.domElement);

    let frameId = 0;
    let disposed = false;
    let contextPaused = false;

    const hideProjectedOverlays = () => {
      const nameMap = nameElementsRefRef.current?.current;
      if (nameMap) {
        for (const el of nameMap.values()) {
          el.style.visibility = 'hidden';
        }
      }
      const bubbleMap = bubbleElementsRefRef.current?.current;
      if (bubbleMap) {
        for (const el of bubbleMap.values()) {
          el.style.visibility = 'hidden';
        }
      }
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      if (disposed) return;
      contextPaused = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      hideProjectedOverlays();
      setContextLost(true);
      onViewportUnavailableChangeRef.current?.(true);
    };

    // Scene & Studio Environment (transparent canvas so courtyard backdrop shows behind)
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
    let lastReportedMood: CourtyardMood =
      weatherMode === 'rain' ? 'rain' : weatherMode === 'night' ? 'night' : initialPeriod;
    onWeatherRef.current?.(weatherMode);
    setBackdropMood(lastReportedMood);

    const initialPreset = DAY_PRESETS[initialPeriod];
    scene.background = null;
    scene.fog = null;

    let pmremGenerator = new THREE.PMREMGenerator(renderer);
    const buildRoomEnv = (pmrem: THREE.PMREMGenerator) => {
      const envScene = new RoomEnvironment();
      const rt = pmrem.fromScene(envScene, 0.04);
      envScene.dispose();
      return rt;
    };
    let envRT = buildRoomEnv(pmremGenerator);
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
      // Modest sideways arc with a little extra swing toward the back wall to see the telephone clearly
      controls.minAzimuthAngle = 0.08;
      controls.maxAzimuthAngle = 1.42;
      controls.minDistance = 6.2;
    };

    const applyAvatarOrbitLimits = () => {
      controls.minPolarAngle = 0.4;
      controls.maxPolarAngle = 1.32;
      controls.minAzimuthAngle = 0.12;
      controls.maxAzimuthAngle = 1.42;
      controls.minDistance = 3.6;
    };

    const applyObjectFocusLimits = () => {
      controls.minPolarAngle = 0.45;
      controls.maxPolarAngle = 1.48;
      controls.minAzimuthAngle = -0.58;
      controls.maxAzimuthAngle = 1.42;
      controls.minDistance = 1.6;
    };

    applyDefaultOrbitLimits();
    controls.maxDistance = 13.6;
    controls.update();

    const savedCamPos = DEFAULT_CAMERA_POS.clone();
    const savedCamTarget = DEFAULT_CAMERA_TARGET.clone();
    const camGoalPos = DEFAULT_CAMERA_POS.clone();
    const camGoalTarget = DEFAULT_CAMERA_TARGET.clone();
    let hasSavedPreFocus = false;
    let camAnimating = false;
    let restoreDefaultLimitsOnArrive = false;
    let objectFocused = false;
    let lastShelfPlacementZoom = false;

    const handleControlsStart = () => {
      camAnimating = false;
      if (!avatarFocusRef.current && !objectFocused) {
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
    const shadowSize = isPhone ? 512 : 2048;
    dirLight.shadow.mapSize.set(shadowSize, shadowSize);
    dirLight.shadow.camera.left = -5.5;
    dirLight.shadow.camera.right = 5.5;
    dirLight.shadow.camera.top = 5.5;
    dirLight.shadow.camera.bottom = -5.5;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 20;
    dirLight.shadow.bias = -0.0008;
    dirLight.shadow.normalBias = 0.025;
    scene.add(dirLight);

    // Build Room, Effects, Optional Multi-Pet Simulation, and Optional Member Avatar
    const tracker = createVoxelResourceTracker();
    const room = buildVoxelRoom(tracker, overrides);
    room.applyDecorAndHouse(initialCustom.decor, initialCustom.house);
    scene.add(room.roomGroup);

    const startRugVisible = initialCustom.decor.rug !== 'off';
    const effects = createVoxelEffects(room.roomGroup, tracker);
    effects.setRugVisible(startRugVisible);

    const multiPetSim = showPet
      ? createMultiPetSimulation({
          scene,
          room,
          tracker,
          effects,
          isLivingRoom,
        })
      : null;

    if (multiPetSim) {
      multiPetSim.syncPets(petsRef.current, startRugVisible);
      petsDirtyRef.current = false;
    }

    interface HumanActor {
      memberId: string;
      active: boolean;
      isClaimedByMe: boolean;
      pose: CharacterPose;
      fixedYaw?: number;
      rig: VoxelHumanRefs;
      pos: THREE.Vector3;
      targetPos: THREE.Vector3;
      yaw: number;
      targetYaw: number;
      isWalking: boolean;
      lastSyncedX: number;
      lastSyncedZ: number;
    }

    const humanActors = new Map<string, HumanActor>();
    let editorPreviewHuman: VoxelHumanRefs | null = null;

    const syncEditorPreview = () => {
      const memberPresent = Boolean(humanActors.get(roomKey)?.active);
      const traits = memberAvatarTraitsRef.current;
      if (!avatarFocusRef.current || !traits || memberPresent) {
        if (editorPreviewHuman) {
          editorPreviewHuman.rootGroup.visible = false;
        }
        return;
      }
      if (!editorPreviewHuman) {
        editorPreviewHuman = buildVoxelHuman(tracker, traits);
        const rugVisibleNow = customizationRef.current.decor.rug !== 'off';
        editorPreviewHuman.rootGroup.position.set(
          room.rugSpot.x,
          getFloorHeightAt(room.rugSpot.x, room.rugSpot.z, rugVisibleNow),
          room.rugSpot.z,
        );
        editorPreviewHuman.rootGroup.rotation.y = Math.atan2(
          camera.position.x - editorPreviewHuman.rootGroup.position.x,
          camera.position.z - editorPreviewHuman.rootGroup.position.z,
        );
        scene.add(editorPreviewHuman.rootGroup);
      } else {
        editorPreviewHuman.applyTraits(traits);
      }
      editorPreviewHuman.rootGroup.visible = true;
    };

    const syncRoomCharacters = (chars: RoomCharacter[], rugVisibleNow: boolean) => {
      const keepIds = new Set(chars.map((char) => char.memberId));
      for (const actor of humanActors.values()) {
        if (!keepIds.has(actor.memberId)) {
          actor.active = false;
          actor.isWalking = false;
          actor.rig.rootGroup.visible = false;
        }
      }

      const hasLaptopWorker = chars.some((char) => char.pose === 'work_laptop');
      room.setStudyDeskVisible?.(hasLaptopWorker);

      for (const char of chars) {
        const pose: CharacterPose = char.pose ?? 'stand';
        const fixedYaw = char.fixedYaw;
        const skipFloorClamp = pose === 'sit_chair' || pose === 'work_laptop';
        const resolved = skipFloorClamp
          ? { x: char.location.x, z: char.location.z }
          : clampToOpenFloor(char.location.x, char.location.z, isLivingRoom);
        const floorY = skipFloorClamp
          ? FLOOR_TOP_Y
          : getFloorHeightAt(resolved.x, resolved.z, rugVisibleNow);
        const isMine =
          char.isClaimedByMe ||
          (claimedMemberIdRef.current !== null && char.memberId === claimedMemberIdRef.current);
        const existing = humanActors.get(char.memberId);

        if (!existing) {
          const rig = buildVoxelHuman(tracker, char.traits);
          const initYaw =
            fixedYaw ??
            Math.atan2(camera.position.x - resolved.x, camera.position.z - resolved.z);
          rig.rootGroup.position.set(resolved.x, floorY, resolved.z);
          rig.rootGroup.rotation.y = initYaw;
          scene.add(rig.rootGroup);
          humanActors.set(char.memberId, {
            memberId: char.memberId,
            active: true,
            isClaimedByMe: isMine,
            pose,
            fixedYaw,
            rig,
            pos: new THREE.Vector3(resolved.x, floorY, resolved.z),
            targetPos: new THREE.Vector3(resolved.x, floorY, resolved.z),
            yaw: initYaw,
            targetYaw: initYaw,
            isWalking: false,
            lastSyncedX: resolved.x,
            lastSyncedZ: resolved.z,
          });
          continue;
        }

        const wasActive = existing.active;
        existing.active = true;
        existing.isClaimedByMe = isMine;
        existing.pose = pose;
        existing.fixedYaw = fixedYaw;
        existing.rig.applyTraits(char.traits);
        existing.rig.rootGroup.visible = true;

        const syncedMoved =
          Math.hypot(resolved.x - existing.lastSyncedX, resolved.z - existing.lastSyncedZ) > 0.01;
        existing.lastSyncedX = resolved.x;
        existing.lastSyncedZ = resolved.z;

        if (!wasActive) {
          const snapYaw =
            fixedYaw ??
            Math.atan2(camera.position.x - resolved.x, camera.position.z - resolved.z);
          existing.pos.set(resolved.x, floorY, resolved.z);
          existing.targetPos.set(resolved.x, floorY, resolved.z);
          existing.yaw = snapYaw;
          existing.targetYaw = snapYaw;
          existing.isWalking = false;
          existing.rig.rootGroup.position.copy(existing.pos);
          existing.rig.rootGroup.rotation.y = snapYaw;
        } else if (syncedMoved) {
          existing.targetPos.set(resolved.x, floorY, resolved.z);
          const distToTarget = Math.hypot(resolved.x - existing.pos.x, resolved.z - existing.pos.z);
          existing.isWalking = distToTarget > 0.06;
          if (!existing.isWalking && fixedYaw !== undefined) {
            existing.targetYaw = fixedYaw;
          }
        } else if (!existing.isWalking && fixedYaw !== undefined) {
          existing.targetYaw = fixedYaw;
        }
      }

      syncEditorPreview();
    };

    syncHumanAvatarRef.current = () => {
      syncEditorPreview();
    };

    syncRoomCharacters(roomCharactersRef.current, startRugVisible);
    roomCharactersDirtyRef.current = false;

    const setAvatarFocusGoals = () => {
      const focusedActor = humanActors.get(roomKey);
      const focusX = focusedActor && focusedActor.active ? focusedActor.pos.x : room.rugSpot.x;
      const focusZ = focusedActor && focusedActor.active ? focusedActor.pos.z : room.rugSpot.z;
      const floorY = getFloorHeightAt(
        focusX,
        focusZ,
        customizationRef.current.decor.rug !== 'off',
      );
      const halfFovRad = THREE.MathUtils.degToRad(camera.fov * 0.5);
      const focusDist = THREE.MathUtils.clamp(2.02 / Math.tan(halfFovRad), 4.6, 6.75);
      camGoalTarget.set(focusX, floorY + 0.24, focusZ);
      camGoalPos.copy(camGoalTarget).addScaledVector(AVATAR_FOCUS_DIR, focusDist);
    };

    const zoomToObject = (
      label: string,
      target: THREE.Vector3,
      camPos: THREE.Vector3,
    ) => {
      if (!hasSavedPreFocus && !avatarFocusRef.current) {
        savedCamPos.copy(camera.position);
        savedCamTarget.copy(controls.target);
        hasSavedPreFocus = true;
      }
      objectFocused = true;
      applyObjectFocusLimits();
      camGoalTarget.copy(target);
      camGoalPos.copy(camPos);
      restoreDefaultLimitsOnArrive = false;
      camAnimating = true;
      onFocusChangeRef.current?.(label);
    };

    const triggerCameraReset = () => {
      if (avatarFocusRef.current) {
        applyAvatarOrbitLimits();
        setAvatarFocusGoals();
        restoreDefaultLimitsOnArrive = false;
      } else {
        objectFocused = false;
        onFocusChangeRef.current?.(null);
        camGoalPos.copy(DEFAULT_CAMERA_POS);
        camGoalTarget.copy(DEFAULT_CAMERA_TARGET);
        hasSavedPreFocus = false;
        restoreDefaultLimitsOnArrive = true;
      }
      camAnimating = true;
    };

    const syncAvatarFocus = (focused: boolean) => {
      syncEditorPreview();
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

    const syncTvSlideshow = (active: boolean, slides: TvSlideEntry[]) => {
      room.setTvSlideshow?.(active, slides);
    };
    syncTvSlideshowRef.current = syncTvSlideshow;
    if (tvSlideshowActiveRef.current) {
      syncTvSlideshow(true, tvSlidesRef.current);
    }

    // Dedicated group for user-placed items (real wall photos, flat shelf cutouts, and legacy floor items)
    let itemsDisposed = false;
    const placedItemsGroup = new THREE.Group();
    scene.add(placedItemsGroup);
    const builtItemsMap = new Map<
      string,
      {
        object: THREE.Object3D;
        pngDataUrl: string;
        spot: ItemSpot;
        shelfObjectKind?: ShelfObjectKind;
        dispose: () => void;
      }
    >();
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
          if (
            existing.pngDataUrl === item.pngDataUrl &&
            existing.spot === item.spot &&
            existing.shelfObjectKind === item.shelfObjectKind
          ) {
            existing.object.position.set(item.x, item.y, item.z);
            continue;
          }
          placedItemsGroup.remove(existing.object);
          existing.dispose();
          builtItemsMap.delete(item.id);
        }
        if (item.spot === 'shelf' && item.shelfObjectKind) {
          try {
            const built = buildShelfKeepsakeMesh(item.shelfObjectKind);
            built.object.userData.placedItemId = item.id;
            built.object.position.set(item.x, item.y, item.z);
            placedItemsGroup.add(built.object);
            builtItemsMap.set(item.id, {
              ...built,
              pngDataUrl: item.pngDataUrl,
              spot: item.spot,
              shelfObjectKind: item.shelfObjectKind,
            });
          } catch (err) {
            console.warn('[shelf-item] failed to build:', err instanceof Error ? err.message : err);
          }
          continue;
        }
        if (
          item.spot !== 'wall' &&
          item.spot !== 'shelf' &&
          item.modelParts &&
          item.modelParts.length > 0
        ) {
          try {
            const built = buildModelGroup(item.modelParts);
            built.object.userData.placedItemId = item.id;
            built.object.position.set(item.x, item.y, item.z);
            placedItemsGroup.add(built.object);
            builtItemsMap.set(item.id, {
              ...built,
              pngDataUrl: item.pngDataUrl,
              spot: item.spot,
            });
          } catch (err) {
            console.warn('[model-item] failed to build:', err instanceof Error ? err.message : err);
          }
          continue;
        }
        if (pendingItemIds.has(item.id)) continue;
        pendingItemIds.add(item.id);

        const buildPromise =
          item.spot === 'wall'
            ? buildWallFramePhotoMesh(item.pngDataUrl).then((res) => ({
                object: res.object,
                dispose: res.dispose,
              }))
            : item.spot === 'shelf'
              ? buildFlatShelfCutoutMesh(item.pngDataUrl).then((res) => ({
                  object: res.object,
                  dispose: res.dispose,
                }))
              : buildVoxelItemMesh(item.pngDataUrl, item.spot).then((res) => ({
                  object: res.mesh as THREE.Object3D,
                  dispose: res.dispose,
                }));

        buildPromise
          .then((built) => {
            pendingItemIds.delete(item.id);
            const stillWanted = placedItemsRef.current.some((entry) => entry.id === item.id);
            if (itemsDisposed || !stillWanted) {
              built.dispose();
              return;
            }
            const latest = placedItemsRef.current.find((entry) => entry.id === item.id) ?? item;
            built.object.userData.placedItemId = latest.id;
            built.object.position.set(latest.x, latest.y, latest.z);
            placedItemsGroup.add(built.object);
            builtItemsMap.set(item.id, {
              object: built.object,
              pngDataUrl: latest.pngDataUrl,
              spot: latest.spot,
              dispose: built.dispose,
            });
          })
          .catch((err) => {
            pendingItemIds.delete(item.id);
            console.warn('[memory-item] failed to build:', err instanceof Error ? err.message : err);
          });
      }
    };

    syncPlacedItemsRef.current = syncPlacedItems;
    syncPlacedItems(placedItemsRef.current);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pre-allocated math helpers
    const targetSkyColor = new THREE.Color();
    const targetBeamColor = new THREE.Color();
    const targetDirColor = new THREE.Color();
    const targetHemiSky = new THREE.Color();
    const targetHemiGround = new THREE.Color();
    const targetDirPos = new THREE.Vector3();
    const bubbleProjVec = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const ndcPointer = new THREE.Vector2();

    let lampOn = initialCustom.decor.lamp !== 'off';
    let currentPeriod: DayPeriod = initialPeriod;
    let plantShakeAmp = 0;
    let plantShakePhase = 0;
    let lastEmittedStatus = '';
    let elapsed = 0;
    let lastTime = performance.now();
    customDirtyRef.current = false;

    const emitStatus = (text: string) => {
      if (text !== lastEmittedStatus) {
        lastEmittedStatus = text;
        onStatusRef.current?.(text);
      }
    };

    // Raycasting: Pets, Avatar, Placed Items, Lamp, Plant, Window, Floor + Double-tap reset
    let pointerDownX = 0;
    let pointerDownY = 0;
    let pointerMovedDist = 0;
    let activePointerId: number | null = null;
    let lastEmptyTapAt = 0;
    let lastRoomTapAt = 0;

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndcPointer.x = ((clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      ndcPointer.y = -((clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
      raycaster.setFromCamera(ndcPointer, camera);
    };

    const tourBox = new THREE.Box3();
    const tourCornerVec = new THREE.Vector3();
    let lastEmittedTourCharacter: TourRect | null = null;
    let lastEmittedTourPet: TourRect | null = null;
    let lastEmittedTourTelephone: TourRect | null = null;
    let hadTourTargetsActive = false;

    const projectTourBox = (obj: THREE.Object3D, padPx: number): TourRect | null => {
      const canvasRect = renderer.domElement.getBoundingClientRect();
      if (canvasRect.width <= 0 || canvasRect.height <= 0) return null;
      obj.updateWorldMatrix(true, false);
      tourBox.setFromObject(obj);
      if (tourBox.isEmpty()) return null;

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let hasInFrustum = false;

      const xs = [tourBox.min.x, tourBox.max.x];
      const ys = [tourBox.min.y, tourBox.max.y];
      const zs = [tourBox.min.z, tourBox.max.z];
      for (const cx of xs) {
        for (const cy of ys) {
          for (const cz of zs) {
            tourCornerVec.set(cx, cy, cz).project(camera);
            if (tourCornerVec.z >= -1 && tourCornerVec.z <= 1) {
              hasInFrustum = true;
            }
            const sx = canvasRect.left + (tourCornerVec.x * 0.5 + 0.5) * canvasRect.width;
            const sy = canvasRect.top + (-tourCornerVec.y * 0.5 + 0.5) * canvasRect.height;
            minX = Math.min(minX, sx);
            maxX = Math.max(maxX, sx);
            minY = Math.min(minY, sy);
            maxY = Math.max(maxY, sy);
          }
        }
      }

      if (!hasInFrustum) return null;
      const clampedLeft = Math.max(canvasRect.left + 4, minX - padPx);
      const clampedTop = Math.max(canvasRect.top + 4, minY - padPx);
      const clampedRight = Math.min(canvasRect.right - 4, maxX + padPx);
      const clampedBottom = Math.min(canvasRect.bottom - 4, maxY + padPx);
      const width = clampedRight - clampedLeft;
      const height = clampedBottom - clampedTop;
      if (width < 14 || height < 14) return null;

      return {
        left: Math.round(clampedLeft),
        top: Math.round(clampedTop),
        width: Math.round(width),
        height: Math.round(height),
      };
    };

    const rectChanged = (a: TourRect | null, b: TourRect | null): boolean => {
      if (a === b) return false;
      if (!a || !b) return true;
      return (
        Math.abs(a.left - b.left) >= 2 ||
        Math.abs(a.top - b.top) >= 2 ||
        Math.abs(a.width - b.width) >= 2 ||
        Math.abs(a.height - b.height) >= 2
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (tourPausedRef.current) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (activePointerId !== null) {
        // Multi-touch gesture (e.g. pinch-zoom): cancel tap tracking so releasing doesn't trigger a floor tap
        activePointerId = null;
        return;
      }
      activePointerId = e.pointerId;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      pointerMovedDist = 0;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (activePointerId === null || e.pointerId !== activePointerId) return;
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      pointerMovedDist = Math.max(pointerMovedDist, dist);
    };

    const handlePointerCancel = (e: PointerEvent) => {
      if (e.pointerId === activePointerId) {
        activePointerId = null;
        pointerMovedDist = 0;
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (tourPausedRef.current) {
        activePointerId = null;
        return;
      }
      if (activePointerId === null || e.pointerId !== activePointerId) return;
      activePointerId = null;
      const tapSlop = e.pointerType === 'touch' ? 12 : 8;
      if (pointerMovedDist >= tapSlop) return;

      const nowTap = performance.now();
      if (nowTap - lastRoomTapAt < 200) return;

      updateNdc(e.clientX, e.clientY);

      // Shelf placement mode: snap strictly to an open shelf cubby slot
      if (
        placementActiveRef.current &&
        placementSpotRef.current === 'shelf' &&
        room.shelfSlots &&
        room.shelfSlots.length > 0
      ) {
        const shelfItems = placedItemsRef.current.filter((item) => item.spot === 'shelf');
        const occupiedKeys = new Set(
          shelfItems.map((item) => makeShelfSlotKey(item.x, item.y, item.z)),
        );
        const occupiedSlotIds = new Set(
          shelfItems.map((item) => item.slotId).filter((id): id is string => Boolean(id)),
        );
        const openSlots = room.shelfSlots.filter(
          (slot) => !occupiedKeys.has(slot.key) && !occupiedSlotIds.has(slot.id),
        );
        if (openSlots.length > 0) {
          const slotHits = raycaster.intersectObjects(
            openSlots.map((slot) => slot.hitBox),
            false,
          );
          if (slotHits.length > 0) {
            const matchedSlot = openSlots.find((slot) => slot.hitBox === slotHits[0].object);
            if (matchedSlot) {
              lastRoomTapAt = nowTap;
              onPlaceOnFloorRef.current?.(
                matchedSlot.worldPos.x,
                matchedSlot.worldPos.y,
                matchedSlot.worldPos.z,
                matchedSlot.id,
              );
              emitStatus('PLACED ON SHELF');
              return;
            }
          }
        }
        return;
      }

      const propTargets: THREE.Object3D[] = [
        room.lampHitBox,
        room.windowHitBox,
        room.floorCollider,
      ];
      if (room.plantGroup.visible) {
        propTargets.push(room.plantHitBox);
      }
      if (room.phoneHitBox) {
        propTargets.push(room.phoneHitBox);
      }
      if (room.tvHitBox) {
        propTargets.push(room.tvHitBox);
      }
      if (room.radioHitBox) {
        propTargets.push(room.radioHitBox);
      }
      if (room.wallArtHitBox) {
        propTargets.push(room.wallArtHitBox);
      }
      if (room.shelfHitBox) {
        propTargets.push(room.shelfHitBox);
      }
      const nearestHits = raycaster.intersectObjects(propTargets, false);
      const nearestPropDist = nearestHits.length > 0 ? nearestHits[0].distance : Infinity;

      if (!placementActiveRef.current) {
        type ForegroundHit =
          | { kind: 'pet'; distance: number; petId: string }
          | { kind: 'human'; distance: number; rig: VoxelHumanRefs }
          | { kind: 'item'; distance: number; itemId: string };

        let bestForeground: ForegroundHit | null = null;

        if (multiPetSim) {
          const petBoxes = multiPetSim.getActiveHitBoxes();
          if (petBoxes.length > 0) {
            const petHits = raycaster.intersectObjects(
              petBoxes.map((entry) => entry.hitBox),
              false,
            );
            if (petHits.length > 0) {
              const hit = petHits[0];
              const matched = petBoxes.find((entry) => entry.hitBox === hit.object);
              if (matched) {
                bestForeground = {
                  kind: 'pet',
                  distance: hit.distance,
                  petId: matched.petId,
                };
              }
            }
          }
        }

        const visibleHumans: VoxelHumanRefs[] = [];
        for (const actor of humanActors.values()) {
          if (actor.active && actor.rig.rootGroup.visible) {
            visibleHumans.push(actor.rig);
          }
        }
        if (editorPreviewHuman && editorPreviewHuman.rootGroup.visible) {
          visibleHumans.push(editorPreviewHuman);
        }
        if (visibleHumans.length > 0) {
          const avatarHits = raycaster.intersectObjects(
            visibleHumans.map((rig) => rig.hitBox),
            false,
          );
          if (
            avatarHits.length > 0 &&
            (!bestForeground || avatarHits[0].distance < bestForeground.distance)
          ) {
            const matchedRig = visibleHumans.find((rig) => rig.hitBox === avatarHits[0].object);
            if (matchedRig) {
              bestForeground = {
                kind: 'human',
                distance: avatarHits[0].distance,
                rig: matchedRig,
              };
            }
          }
        }

        if (placedItemsGroup.children.length > 0) {
          const itemHits = raycaster.intersectObjects(placedItemsGroup.children, true);
          if (itemHits.length > 0) {
            const itemHit = itemHits[0];
            if (!bestForeground || itemHit.distance < bestForeground.distance) {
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
                bestForeground = {
                  kind: 'item',
                  distance: itemHit.distance,
                  itemId: hitItemId,
                };
              }
            }
          }
        }

        if (bestForeground && bestForeground.distance <= nearestPropDist + 0.15) {
          lastRoomTapAt = nowTap;
          if (bestForeground.kind === 'pet') {
            onSelectPetRef.current?.(bestForeground.petId);
            return;
          }
          if (bestForeground.kind === 'human') {
            let matchedActor: HumanActor | null = null;
            for (const actor of humanActors.values()) {
              if (actor.active && actor.rig === bestForeground.rig) {
                matchedActor = actor;
                break;
              }
            }
            const isOtherMember =
              matchedActor !== null &&
              !matchedActor.isClaimedByMe &&
              claimedMemberIdRef.current !== matchedActor.memberId;
            if (isOtherMember && matchedActor && onSelectOtherMemberRef.current) {
              onSelectPetRef.current?.(null);
              onSelectOtherMemberRef.current(matchedActor.memberId);
              return;
            }
            bestForeground.rig.triggerWave();
            emitStatus('WAVING');
            return;
          }
          onSelectPlacedItemRef.current?.(bestForeground.itemId);
          const matched = placedItemsRef.current.find(
            (entry) => entry.id === bestForeground.itemId,
          );
          if (matched) {
            emitStatus(matched.name.toUpperCase());
            if (matched.spot === 'wall') {
              zoomToObject(
                matched.name.toUpperCase(),
                new THREE.Vector3(matched.x, matched.y, matched.z),
                new THREE.Vector3(matched.x + 0.12, matched.y - 0.06, matched.z + 2.05),
              );
            } else if (matched.spot === 'shelf') {
              zoomToObject(
                matched.name.toUpperCase(),
                new THREE.Vector3(matched.x, matched.y + 0.2, matched.z),
                new THREE.Vector3(matched.x, matched.y + 0.28, matched.z + 1.85),
              );
            }
          }
          return;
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
        if (isLivingRoom) {
          effects.spawnLeafRustle(-2.64, 0.04, 2.54);
        } else {
          effects.spawnLeafRustle(2.46, 0.04, -2.5);
        }
        if (multiPetSim) {
          onHabitEventRef.current?.('plant_rustle', currentPeriod, weatherMode, lampOn);
        }
        emitStatus('PLANT RUSTLED');
        return;
      }

      // 3. Window -> Cycle outdoor weather & sync HOUSE window state
      if (closestHit.object === room.windowHitBox) {
        lastRoomTapAt = nowTap;
        onHabitEventRef.current?.('weather_toggle', currentPeriod, weatherMode, lampOn);
        onCycleWeatherFromRoomRef.current?.();
        return;
      }

      // 3b. Wall telephone (Living Room only) -> open family phone sheet without moving character
      if (room.phoneHitBox && closestHit.object === room.phoneHitBox) {
        lastRoomTapAt = nowTap;
        onOpenPhoneRef.current?.();
        emitStatus('TELEPHONE');
        return;
      }

      // 3c. Smart TV (Living Room) -> toggle 4-second memory photo slideshow & smooth zoom
      if (room.tvHitBox && closestHit.object === room.tvHitBox) {
        lastRoomTapAt = nowTap;
        const willStart = !tvSlideshowActiveRef.current;
        onToggleTvSlideshowRef.current?.();
        if (willStart) {
          zoomToObject(
            'TV',
            new THREE.Vector3(0.52, 1.48, -3.02),
            new THREE.Vector3(0.52, 1.56, 0.35),
          );
          emitStatus('TV SLIDESHOW');
        } else {
          if (objectFocused) {
            triggerCameraReset();
          }
          emitStatus('TV');
        }
        return;
      }

      // 3c-2. Tabletop Radio (Living Room, near TV) -> toggle sequential saved/demo voice clips
      if (room.radioHitBox && closestHit.object === room.radioHitBox) {
        lastRoomTapAt = nowTap;
        onToggleRadioRef.current?.();
        emitStatus('RADIO');
        return;
      }

      // 3d. Framed Wall Art Duo (Living Room) -> smooth zoom onto the wall prints
      if (room.wallArtHitBox && closestHit.object === room.wallArtHitBox) {
        lastRoomTapAt = nowTap;
        zoomToObject(
          'WALL ART',
          new THREE.Vector3(-1.99, 2.52, -3.12),
          new THREE.Vector3(-1.82, 2.46, -0.55),
        );
        emitStatus('WALL ART');
        return;
      }

      // 3e. Big 3x3 Display Shelf (Personal Rooms) -> smooth zoom onto all 9 cubbies
      if (room.shelfHitBox && closestHit.object === room.shelfHitBox) {
        lastRoomTapAt = nowTap;
        zoomToObject(
          'SHELF',
          new THREE.Vector3(SHELF_ORIGIN_X, SHELF_FOCUS_Y, SHELF_ORIGIN_Z),
          new THREE.Vector3(SHELF_ORIGIN_X, 1.5, 1.25),
        );
        emitStatus('SHELF');
        return;
      }

      // 4. Floor / Rug -> Place item when placing, otherwise walk ONLY my claimed character (never move pets)
      lastRoomTapAt = nowTap;
      const rugOn = customizationRef.current.decor.rug !== 'off';
      const pt = clampToOpenFloor(closestHit.point.x, closestHit.point.z, isLivingRoom);
      if (placementActiveRef.current && closestHit.object === room.floorCollider) {
        effects.spawnRipple(pt.x, pt.z);
        const y = getFloorHeightAt(pt.x, pt.z, rugOn);
        onPlaceOnFloorRef.current?.(pt.x, y, pt.z);
        emitStatus('ITEM PLACED');
        return;
      }
      if (selectedMemberIdRef.current !== null && onSelectOtherMemberRef.current) {
        onSelectOtherMemberRef.current(null);
        return;
      }
      onSelectPetRef.current?.(null);
      if (avatarFocusRef.current) {
        return;
      }
      let myActor: HumanActor | null = null;
      for (const actor of humanActors.values()) {
        if (
          actor.active &&
          (actor.isClaimedByMe ||
            (claimedMemberIdRef.current !== null &&
              actor.memberId === claimedMemberIdRef.current))
        ) {
          myActor = actor;
          break;
        }
      }
      if (!myActor) return;
      effects.spawnRipple(pt.x, pt.z);
      const destY = getFloorHeightAt(pt.x, pt.z, rugOn);
      myActor.pose = 'stand';
      myActor.fixedYaw = undefined;
      myActor.targetPos.set(pt.x, destY, pt.z);
      myActor.isWalking = Math.hypot(pt.x - myActor.pos.x, pt.z - myActor.pos.z) > 0.06;
      onMoveClaimedCharacterRef.current?.(pt.x, pt.z);
    };

    const handleDblClick = () => {
      if (tourPausedRef.current) return;
      triggerCameraReset();
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        lastTime = performance.now();
        if (contextPaused) {
          const gl = renderer.getContext();
          if (gl && !gl.isContextLost()) {
            handleContextRestored();
          }
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('dblclick', handleDblClick);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleResize = () => {
      if (disposed || contextPaused) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      const aspect = w / h;
      const nextRatio = getTargetPixelRatio(isSoftwareGl, isPhoneDevice());
      camera.aspect = aspect;
      camera.fov = computeResponsiveFov(aspect);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(nextRatio);
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Software WebGL pacing
    const afterDraw = (cb: () => void) => {
      if (disposed || contextPaused) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || gl.isContextLost()) return;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed || contextPaused) {
          if (sync && !gl.isContextLost()) gl.deleteSync(sync);
          return;
        }
        if (gl.isContextLost()) return;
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
      if (disposed || contextPaused) return;

      const now = performance.now();
      const dt = clampDeltaTime((now - lastTime) / 1000);
      lastTime = now;
      if (!reducedMotion) {
        elapsed += dt;
      }

      const custom = customizationRef.current;
      const rugVisible = custom.decor.rug !== 'off';

      // Apply live DECOR & HOUSE updates in-place (zero scene rebuilds)
      if (customDirtyRef.current) {
        customDirtyRef.current = false;
        room.applyDecorAndHouse(custom.decor, custom.house);
        effects.setRugVisible(rugVisible);
        lampOn = custom.decor.lamp !== 'off';
      }

      // Sync pets by ref without rebuilding the canvas
      if (multiPetSim && petsDirtyRef.current) {
        petsDirtyRef.current = false;
        multiPetSim.syncPets(petsRef.current, rugVisible);
      }

      // Sync characters currently located in this room without rebuilding the canvas
      if (roomCharactersDirtyRef.current) {
        roomCharactersDirtyRef.current = false;
        syncRoomCharacters(roomCharactersRef.current, rugVisible);
      }

      if (room.setShelfPlacementHighlight) {
        const showShelfSlots =
          placementActiveRef.current && placementSpotRef.current === 'shelf';
        const occupiedKeys = new Set<string>();
        if (showShelfSlots) {
          for (const item of placedItemsRef.current) {
            if (item.spot !== 'shelf') continue;
            occupiedKeys.add(makeShelfSlotKey(item.x, item.y, item.z));
            if (item.slotId && room.shelfSlots) {
              const matchedSlot = room.shelfSlots.find((slot) => slot.id === item.slotId);
              if (matchedSlot) {
                occupiedKeys.add(matchedSlot.key);
              }
            }
          }
        }
        room.setShelfPlacementHighlight(showShelfSlots, occupiedKeys);

        if (showShelfSlots && !lastShelfPlacementZoom) {
          lastShelfPlacementZoom = true;
          zoomToObject(
            'SHELF',
            new THREE.Vector3(SHELF_ORIGIN_X, SHELF_FOCUS_Y, SHELF_ORIGIN_Z),
            new THREE.Vector3(SHELF_ORIGIN_X, 1.5, 1.45),
          );
        } else if (!showShelfSlots && lastShelfPlacementZoom) {
          lastShelfPlacementZoom = false;
          triggerCameraReset();
        }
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

      const nextMood: CourtyardMood =
        weatherMode === 'rain' ? 'rain' : weatherMode === 'night' ? 'night' : activePeriod;
      if (nextMood !== lastReportedMood) {
        lastReportedMood = nextMood;
        setBackdropMood(nextMood);
      }

      const activeDayPreset =
        weatherMode === 'rain'
          ? RAIN_PRESET
          : custom.house.timeLighting === 'auto' && weatherMode === 'night'
            ? DAY_PRESETS.night
            : DAY_PRESETS[activePeriod];
      const lightDamp = Math.min(1, dt * 4.5);

      targetSkyColor.set(
        weatherMode === 'night' ? DAY_PRESETS.night.sky : activeDayPreset.sky,
      );
      targetBeamColor.set(activeDayPreset.beam);
      targetDirColor.set(activeDayPreset.dirColor);
      targetHemiSky.set(activeDayPreset.hemiSky);
      targetHemiGround.set(activeDayPreset.hemiGround);
      targetDirPos.set(...activeDayPreset.dirPos);

      room.skyMaterial.color.lerp(targetSkyColor, lightDamp);
      room.windowBeamMaterial.color.lerp(targetBeamColor, lightDamp);
      room.windowBeamMaterial.opacity +=
        (activeDayPreset.beamOpacity - room.windowBeamMaterial.opacity) * lightDamp;
      dirLight.color.lerp(targetDirColor, lightDamp);
      dirLight.intensity += (activeDayPreset.dirIntensity - dirLight.intensity) * lightDamp;
      dirLight.position.lerp(targetDirPos, lightDamp);
      hemiLight.color.lerp(targetHemiSky, lightDamp);
      hemiLight.groundColor.lerp(targetHemiGround, lightDamp);
      hemiLight.intensity += (activeDayPreset.hemiIntensity - hemiLight.intensity) * lightDamp;
      scene.environmentIntensity +=
        (activeDayPreset.envIntensity - scene.environmentIntensity) * lightDamp;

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
      const showNightSky = weatherMode === 'night';
      room.nightSkyGroup.visible = showNightSky;
      effects.setRaining(weatherMode === 'rain');

      for (let i = 0; i < room.cloudGroups.length; i++) {
        const cloud = room.cloudGroups[i];
        cloud.visible = !showNightSky;
        if (!reducedMotion && cloud.visible) {
          cloud.position.z += (0.14 + i * 0.04) * dt;
          if (cloud.position.z > 0.85) cloud.position.z = -0.85;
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

      room.updateDetails?.(elapsed, false, reducedMotion, {
        phoneRinging: phoneHasUnheardRef.current,
        phoneRingingActive: phoneRingingActiveRef.current,
        radioPlaying: radioPlayingRef.current,
      });

      // Update all human characters located in this room + idle separation
      const activeHumans: HumanActor[] = [];
      for (const actor of humanActors.values()) {
        if (!actor.active) continue;
        activeHumans.push(actor);
        if (actor.isWalking) {
          const clampedDest = clampToOpenFloor(actor.targetPos.x, actor.targetPos.z, isLivingRoom);
          const dx = clampedDest.x - actor.pos.x;
          const dz = clampedDest.z - actor.pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist <= 0.06) {
            actor.pos.x = clampedDest.x;
            actor.pos.z = clampedDest.z;
            actor.isWalking = false;
          } else {
            actor.targetYaw = Math.atan2(dx, dz);
            const step = Math.min(dist, 1.65 * dt);
            const nextPt = clampToOpenFloor(
              actor.pos.x + (dx / dist) * step,
              actor.pos.z + (dz / dist) * step,
              isLivingRoom,
            );
            actor.pos.x = nextPt.x;
            actor.pos.z = nextPt.z;
          }
        }
        if (!actor.isWalking) {
          actor.targetYaw =
            actor.fixedYaw !== undefined
              ? actor.fixedYaw
              : Math.atan2(camera.position.x - actor.pos.x, camera.position.z - actor.pos.z);
        }
      }

      for (let i = 0; i < activeHumans.length; i++) {
        const a = activeHumans[i];
        if (a.isWalking || a.pose !== 'stand') continue;
        for (let j = i + 1; j < activeHumans.length; j++) {
          const b = activeHumans[j];
          if (b.isWalking || b.pose !== 'stand') continue;
          const dx = b.pos.x - a.pos.x;
          const dz = b.pos.z - a.pos.z;
          const dist = Math.hypot(dx, dz);
          const minDist = 0.72;
          if (dist >= minDist) continue;
          const overlap = (minDist - dist) * 0.5;
          let nx = 0;
          let nz = 0;
          if (dist > 0.001) {
            nx = dx / dist;
            nz = dz / dist;
          } else {
            const angle = (i + j + 1) * 1.9;
            nx = Math.cos(angle);
            nz = Math.sin(angle);
          }
          const nextA = clampToOpenFloor(a.pos.x - nx * overlap, a.pos.z - nz * overlap, isLivingRoom);
          const nextB = clampToOpenFloor(b.pos.x + nx * overlap, b.pos.z + nz * overlap, isLivingRoom);
          a.pos.x = nextA.x;
          a.pos.z = nextA.z;
          b.pos.x = nextB.x;
          b.pos.z = nextB.z;
        }
      }

      const humanFloorObstacles: { x: number; z: number }[] = [];
      for (const actor of activeHumans) {
        const isChairSeated = actor.pose === 'sit_chair' || actor.pose === 'work_laptop';
        actor.pos.y = isChairSeated
          ? FLOOR_TOP_Y
          : getFloorHeightAt(actor.pos.x, actor.pos.z, rugVisible);
        actor.yaw += shortestAngleDiff(actor.yaw, actor.targetYaw) * Math.min(1, dt * 10);
        actor.rig.rootGroup.position.copy(actor.pos);
        actor.rig.rootGroup.rotation.y = actor.yaw;
        actor.rig.setSelected(selectedMemberIdRef.current === actor.memberId);
        actor.rig.update(elapsed, dt, reducedMotion, actor.isWalking, actor.pose);
        if (!isChairSeated) {
          humanFloorObstacles.push({ x: actor.pos.x, z: actor.pos.z });
        }
      }

      if (editorPreviewHuman && editorPreviewHuman.rootGroup.visible) {
        const y = getFloorHeightAt(room.rugSpot.x, room.rugSpot.z, rugVisible);
        editorPreviewHuman.rootGroup.position.set(room.rugSpot.x, y, room.rugSpot.z);
        editorPreviewHuman.rootGroup.rotation.y = Math.atan2(
          camera.position.x - editorPreviewHuman.rootGroup.position.x,
          camera.position.z - editorPreviewHuman.rootGroup.position.z,
        );
        editorPreviewHuman.update(elapsed, dt, reducedMotion, false, 'stand');
      }

      // 2. Commands & Multi-Pet Simulation
      const q = commandQueueRef.current;
      if (q.resetCamera) {
        q.resetCamera = false;
        triggerCameraReset();
      }
      while (q.memberWaves.length > 0) {
        const waveMemberId = q.memberWaves.shift();
        if (waveMemberId) {
          const targetActor = humanActors.get(waveMemberId);
          if (targetActor && targetActor.active) {
            targetActor.rig.triggerWave();
            emitStatus('WAVING');
          }
        }
      }

      if (multiPetSim) {
        while (q.petActions.length > 0) {
          const act = q.petActions.shift();
          if (act) {
            multiPetSim.triggerAction(act.petId, act.type);
          }
        }
        multiPetSim.update({
          dt,
          elapsed,
          reducedMotion,
          rugVisible,
          period: currentPeriod,
          weather: weatherMode,
          lampOn,
          habitHistory: habitHistoryRef.current,
          cameraPosition: camera.position,
          selectedPetId: selectedPetIdRef.current,
          humanObstacles: humanFloorObstacles,
        });
      } else {
        q.petActions.length = 0;
      }

      // 3. Smooth Camera Transition (Reset / Avatar Focus & Restore)
      if (camAnimating) {
        const camLambda = 8;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camGoalPos.x, camLambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camGoalPos.y, camLambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camGoalPos.z, camLambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camGoalTarget.x, camLambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camGoalTarget.y, camLambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camGoalTarget.z, camLambda, dt);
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

      controls.enabled = !tourPausedRef.current;
      effects.update(dt);
      controls.update();
      renderer.render(scene, camera);

      if (tourTargetsActiveRef.current) {
        hadTourTargetsActive = true;
        let tourActor: HumanActor | null = null;
        for (const actor of humanActors.values()) {
          if (
            actor.active &&
            actor.rig.rootGroup.visible &&
            !actor.isClaimedByMe &&
            actor.memberId !== claimedMemberIdRef.current
          ) {
            tourActor = actor;
            break;
          }
        }
        if (!tourActor) {
          for (const actor of humanActors.values()) {
            if (actor.active && actor.rig.rootGroup.visible) {
              tourActor = actor;
              break;
            }
          }
        }
        const nextCharRect = tourActor ? projectTourBox(tourActor.rig.hitBox, 10) : null;
        const petHitBoxes = multiPetSim ? multiPetSim.getActiveHitBoxes() : [];
        const firstPetHitBox = petHitBoxes.length > 0 ? petHitBoxes[0].hitBox : null;
        const nextPetRect = firstPetHitBox ? projectTourBox(firstPetHitBox, 10) : null;
        const nextPhoneRect = room.phoneHitBox
          ? projectTourBox(room.phoneHitBox, 10)
          : null;

        if (
          rectChanged(nextCharRect, lastEmittedTourCharacter) ||
          rectChanged(nextPetRect, lastEmittedTourPet) ||
          rectChanged(nextPhoneRect, lastEmittedTourTelephone)
        ) {
          lastEmittedTourCharacter = nextCharRect;
          lastEmittedTourPet = nextPetRect;
          lastEmittedTourTelephone = nextPhoneRect;
          onTourTargetsChangeRef.current?.({
            character: nextCharRect,
            pet: nextPetRect,
            telephone: nextPhoneRect,
          });
        }
      } else if (hadTourTargetsActive) {
        hadTourTargetsActive = false;
        lastEmittedTourCharacter = null;
        lastEmittedTourPet = null;
        lastEmittedTourTelephone = null;
        onTourTargetsChangeRef.current?.({
          character: null,
          pet: null,
          telephone: null,
        });
      }

      const viewW = container.clientWidth;
      const viewH = container.clientHeight;
      const nameTopYByMember = new Map<string, number>();

      const nameMap = nameElementsRefRef.current?.current;
      if (nameMap && nameMap.size > 0) {
        for (const [memberId, el] of nameMap) {
          const actor = humanActors.get(memberId);
          if (
            !actor ||
            !actor.active ||
            !actor.rig.rootGroup.visible ||
            avatarFocusRef.current ||
            viewW <= 0 ||
            viewH <= 0
          ) {
            el.style.visibility = 'hidden';
            continue;
          }
          bubbleProjVec.set(
            actor.pos.x,
            actor.pos.y + actor.rig.getHeadAnchorLocalY() + 0.14,
            actor.pos.z,
          );
          bubbleProjVec.project(camera);
          if (bubbleProjVec.z < -1 || bubbleProjVec.z > 1) {
            el.style.visibility = 'hidden';
            continue;
          }
          const rawX = (bubbleProjVec.x * 0.5 + 0.5) * viewW;
          const rawY = (-bubbleProjVec.y * 0.5 + 0.5) * viewH;
          const nameH = el.offsetHeight || 20;
          const halfW = Math.min(72, Math.max(24, el.offsetWidth / 2));
          const clampedX = Math.max(halfW + 6, Math.min(viewW - halfW - 6, rawX));
          const clampedY = Math.max(nameH + 54, Math.min(viewH - 12, rawY));
          nameTopYByMember.set(memberId, clampedY - nameH);
          el.style.visibility = 'visible';
          el.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(clampedY)}px, 0) translate(-50%, -100%)`;
        }
      }

      const bubbleMap = bubbleElementsRefRef.current?.current;
      if (bubbleMap && bubbleMap.size > 0) {
        for (const [memberId, el] of bubbleMap) {
          const actor = humanActors.get(memberId);
          if (!actor || !actor.active || !actor.rig.rootGroup.visible || viewW <= 0 || viewH <= 0) {
            el.style.visibility = 'hidden';
            continue;
          }
          bubbleProjVec.set(
            actor.pos.x,
            actor.pos.y + actor.rig.getHeadAnchorLocalY() + 0.34,
            actor.pos.z,
          );
          bubbleProjVec.project(camera);
          if (bubbleProjVec.z < -1 || bubbleProjVec.z > 1) {
            el.style.visibility = 'hidden';
            continue;
          }
          const rawX = (bubbleProjVec.x * 0.5 + 0.5) * viewW;
          const rawY = (-bubbleProjVec.y * 0.5 + 0.5) * viewH;
          const bubbleH = el.offsetHeight || 36;
          const halfW = Math.min(96, Math.max(46, el.offsetWidth / 2));
          const clampedX = Math.max(halfW + 6, Math.min(viewW - halfW - 6, rawX));
          const nameTopY = nameTopYByMember.get(memberId);
          const desiredBottomY = nameTopY !== undefined ? Math.min(rawY, nameTopY - 8) : rawY;
          const clampedY = Math.max(bubbleH + 54, Math.min(viewH - 16, desiredBottomY));
          el.style.visibility = 'visible';
          el.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(clampedY)}px, 0) translate(-50%, -100%)`;
        }
      }

      const phoneHintEl = phoneHintElementRefRef.current?.current;
      if (phoneHintEl) {
        if (!room.phoneHitBox || avatarFocusRef.current || viewW <= 0 || viewH <= 0) {
          phoneHintEl.style.visibility = 'hidden';
        } else {
          room.phoneHitBox.getWorldPosition(bubbleProjVec);
          bubbleProjVec.y += 0.36;
          bubbleProjVec.project(camera);
          if (bubbleProjVec.z < -1 || bubbleProjVec.z > 1) {
            phoneHintEl.style.visibility = 'hidden';
          } else {
            const px = Math.max(20, Math.min(viewW - 20, (bubbleProjVec.x * 0.5 + 0.5) * viewW));
            const py = Math.max(66, Math.min(viewH - 18, (-bubbleProjVec.y * 0.5 + 0.5) * viewH));
            phoneHintEl.style.visibility = 'visible';
            phoneHintEl.style.transform = `translate3d(${Math.round(px)}px, ${Math.round(py)}px, 0) translate(-50%, -100%)`;
          }
        }
      }

      const tvHintEl = tvHintElementRefRef.current?.current;
      if (tvHintEl) {
        if (!room.tvHitBox || avatarFocusRef.current || viewW <= 0 || viewH <= 0) {
          tvHintEl.style.visibility = 'hidden';
        } else {
          room.tvHitBox.getWorldPosition(bubbleProjVec);
          bubbleProjVec.x += 0.72;
          bubbleProjVec.y += 0.44;
          bubbleProjVec.project(camera);
          if (bubbleProjVec.z < -1 || bubbleProjVec.z > 1) {
            tvHintEl.style.visibility = 'hidden';
          } else {
            const tx = Math.max(20, Math.min(viewW - 20, (bubbleProjVec.x * 0.5 + 0.5) * viewW));
            const ty = Math.max(66, Math.min(viewH - 18, (-bubbleProjVec.y * 0.5 + 0.5) * viewH));
            tvHintEl.style.visibility = 'visible';
            tvHintEl.style.transform = `translate3d(${Math.round(tx)}px, ${Math.round(ty)}px, 0) translate(-50%, -100%)`;
          }
        }
      }

      const radioHintEl = radioHintElementRefRef.current?.current;
      if (radioHintEl) {
        if (!room.radioHitBox || avatarFocusRef.current || viewW <= 0 || viewH <= 0) {
          radioHintEl.style.visibility = 'hidden';
        } else {
          room.radioHitBox.getWorldPosition(bubbleProjVec);
          bubbleProjVec.y += 0.3;
          bubbleProjVec.project(camera);
          if (bubbleProjVec.z < -1 || bubbleProjVec.z > 1) {
            radioHintEl.style.visibility = 'hidden';
          } else {
            const rx = Math.max(20, Math.min(viewW - 20, (bubbleProjVec.x * 0.5 + 0.5) * viewW));
            const ry = Math.max(66, Math.min(viewH - 18, (-bubbleProjVec.y * 0.5 + 0.5) * viewH));
            radioHintEl.style.visibility = 'visible';
            radioHintEl.style.transform = `translate3d(${Math.round(rx)}px, ${Math.round(ry)}px, 0) translate(-50%, -100%)`;
          }
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const handleContextRestored = () => {
      if (disposed) return;
      const gl = renderer.getContext();
      if (!gl || gl.isContextLost()) return;
      try {
        envRT.dispose();
        pmremGenerator.dispose();
        pmremGenerator = new THREE.PMREMGenerator(renderer);
        envRT = buildRoomEnv(pmremGenerator);
        scene.environment = envRT.texture;
        renderer.setPixelRatio(getTargetPixelRatio(isSoftwareGl, isPhoneDevice()));
        const w = Math.max(container.clientWidth, 1);
        const h = Math.max(container.clientHeight, 1);
        renderer.setSize(w, h);
      } catch {
        // Keep rendering with existing lights if PMREM rebuild fails
      }
      contextPaused = false;
      lastTime = performance.now();
      setContextLost(false);
      onViewportUnavailableChangeRef.current?.(false);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      frameId = requestAnimationFrame(tick);
    };

    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      controls.removeEventListener('start', handleControlsStart);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('dblclick', handleDblClick);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      itemsDisposed = true;
      syncPlacedItemsRef.current = null;
      syncHumanAvatarRef.current = null;
      syncAvatarFocusRef.current = null;
      syncTvSlideshowRef.current = null;
      room.disposeTvSlideshow?.();
      humanActors.clear();
      editorPreviewHuman = null;
      for (const built of builtItemsMap.values()) {
        placedItemsGroup.remove(built.object);
        built.dispose();
      }
      builtItemsMap.clear();
      pendingItemIds.clear();
      scene.clear();
      controls.dispose();
      tracker.disposeAll();
      envRT.dispose();
      pmremGenerator.dispose();
      releaseAndDisposeRenderer(renderer);
    };
  }, [roomKey, showPet, roomColorKey]);

  return (
    <div className="w-full h-full relative overflow-hidden isolate">
      <CourtyardBackdrop mood={backdropMood} />
      <div ref={mountRef} className="relative w-full h-full" />
      {contextLost && (
        <div
          role="alert"
          className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-[#f6f2e8] p-5 text-center"
        >
          <p className="font-pixel-display text-[10px] text-[#1d1b18] leading-relaxed max-w-[260px]">
            3D VIEWPORT PAUSED — RESTORING WEBGL
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="pixel-btn-primary min-h-[40px] px-4 border-2 border-[#1d1b18] font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer shadow-[2px_2px_0_#1d1b18] uppercase"
          >
            TAP TO RELOAD
          </button>
        </div>
      )}
    </div>
  );
};
