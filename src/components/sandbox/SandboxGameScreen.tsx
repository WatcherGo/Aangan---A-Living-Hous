import React, { useEffect, useRef, useState } from 'react';
import {
  BED_ORDER,
  BOWL_ORDER,
  COAT_ORDER,
  COLLAR_ORDER,
  cycleValue,
  DeckTabId,
  DEFAULT_CUSTOMIZATION,
  EAR_ORDER,
  FLOOR_ORDER,
  LAMP_ORDER,
  LampStyle,
  loadSavedCustomization,
  PetSandboxCustomization,
  PLANT_ORDER,
  POSTER_ORDER,
  ROOM_THEME_PRESETS,
  RUG_ORDER,
  saveCustomization,
  SIZE_ORDER,
  TAIL_ORDER,
  THEME_ORDER,
  TIME_LIGHTING_ORDER,
  VOICE_ORDER,
  voiceSizeToStyle,
  voiceStyleToSize,
  WALL_ORDER,
  WINDOW_WEATHER_ORDER,
} from '../../types/customization';
import {
  getHabitHistory,
  HabitActionType,
  HabitPeriod,
  PetHabitHistory,
  recordHabitEvent,
  sanitizeAppearanceParams,
} from '../../services/storage';
import {
  DEFAULT_HUMAN_TRAITS,
  HumanAppearanceTraits,
  RoomColorOverrides,
} from '../../types/family';
import { ItemVoiceStory, PlacedRoomItem } from '../../types/itemCapture';
import { SandboxActionId, SavedPet } from '../../types/pet';
import { DogSoundType, retroAudio } from '../../utils/retroAudio';
import {
  PixelBackIcon,
  PixelBathDropIcon,
  PixelBedIcon,
  PixelBowlIcon,
  PixelChatNavIcon,
  PixelCoatBrushIcon,
  PixelCollarIcon,
  PixelEarsIcon,
  PixelFeedBoneIcon,
  PixelFloorIcon,
  PixelGearIcon,
  PixelLampIcon,
  PixelPetSparkleIcon,
  PixelPlantIcon,
  PixelPlayBallIcon,
  PixelPosterIcon,
  PixelResetRoomIcon,
  PixelResetViewIcon,
  PixelRugIcon,
  PixelSizeScaleIcon,
  PixelSleepMoonIcon,
  PixelSlidersIcon,
  PixelSpeakerOffIcon,
  PixelSpeakerOnIcon,
  PixelTailIcon,
  PixelThemeSparkIcon,
  PixelTimeClockIcon,
  PixelVoiceBarkIcon,
  PixelWalkPawIcon,
  PixelWallsIcon,
  PixelWindowIcon,
} from '../pixel/PixelIcons';
import {
  QuirkId,
  SandboxActionEvent,
  SandboxBehaviorConfig,
  SandboxRoomCanvas,
  SoundTestEvent,
  WeatherMode,
} from './SandboxRoomCanvas';
import { AvatarSetupPanel } from './AvatarSetupPanel';
import { ItemStoryPanel } from './ItemStoryPanel';
import { TestTraitsDrawer } from './TestTraitsDrawer';

const VALID_QUIRKS: readonly QuirkId[] = [
  'head_tilt',
  'happy_spin',
  'tail_wag',
  'quick_bounce',
];

function mapBehaviorToSandbox(pet: SavedPet): SandboxBehaviorConfig {
  const matchedQuirks = pet.behavior.signatureQuirks.filter((q): q is QuirkId =>
    (VALID_QUIRKS as readonly string[]).includes(q),
  );
  return {
    energyStyle: pet.behavior.energyStyle,
    socialStyle: pet.behavior.socialStyle,
    idleHabit: pet.behavior.idleHabit,
    signatureQuirks:
      matchedQuirks.length > 0 ? matchedQuirks : ['head_tilt', 'tail_wag'],
  };
}

export interface RoomSwitcherItem {
  id: string;
  label: string;
}

interface SandboxGameScreenProps {
  activePet?: SavedPet | null;
  roomOwnerName?: string;
  roomKey?: string;
  isMemberRoom?: boolean;
  roomColorOverrides?: RoomColorOverrides;
  switcherItems?: RoomSwitcherItem[];
  activeRoomId?: string;
  onSelectRoom?: (roomId: string) => void;
  onOpenSettings?: () => void;
  onOpenMemberChat?: () => void;
  hasBottomNav?: boolean;
  onBackFromPersonalRoom?: () => void;
  onBackToUploadSetup: () => void;
  placedItems?: PlacedRoomItem[];
  pendingItemName?: string | null;
  onPlaceOnFloor?: (x: number, y: number, z: number) => void;
  onCancelPlacement?: () => void;
  onDeletePlacedItem?: (id: string) => void;
  onSaveItemStory?: (id: string, story: ItemVoiceStory) => void;
  memberAvatarTraits?: HumanAppearanceTraits | null;
  onSaveMemberAvatar?: (traits: HumanAppearanceTraits) => Promise<void> | void;
  onDeleteMemberAvatar?: () => Promise<void> | void;
}

const DECK_TABS: { id: DeckTabId; label: string }[] = [
  { id: 'care', label: 'CARE' },
  { id: 'decor', label: 'DECOR' },
  { id: 'house', label: 'HOUSE' },
  { id: 'look', label: 'LOOK' },
];

const CARE_ACTIONS: {
  id: SandboxActionId;
  label: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'feed', label: 'FEED', Icon: PixelFeedBoneIcon },
  { id: 'play', label: 'PLAY', Icon: PixelPlayBallIcon },
  { id: 'pet', label: 'PET', Icon: PixelPetSparkleIcon },
  { id: 'sleep', label: 'SLEEP', Icon: PixelSleepMoonIcon },
  { id: 'walk', label: 'WALK', Icon: PixelWalkPawIcon },
  { id: 'bath', label: 'BATH', Icon: PixelBathDropIcon },
];

type DecorActionId = 'bed' | 'rug' | 'lamp' | 'plant' | 'poster' | 'bowl';
type HouseActionId = 'walls' | 'floor' | 'window' | 'time' | 'theme' | 'reset';
type LookActionId = 'coat' | 'ears' | 'tail' | 'collar' | 'size' | 'voice';

export const SandboxGameScreen: React.FC<SandboxGameScreenProps> = ({
  activePet,
  roomOwnerName,
  roomKey,
  isMemberRoom = false,
  roomColorOverrides,
  switcherItems,
  activeRoomId,
  onSelectRoom,
  onOpenSettings,
  onOpenMemberChat,
  hasBottomNav = false,
  onBackFromPersonalRoom,
  onBackToUploadSetup,
  placedItems = [],
  pendingItemName = null,
  onPlaceOnFloor,
  onCancelPlacement,
  onDeletePlacedItem,
  onSaveItemStory,
  memberAvatarTraits = null,
  onSaveMemberAvatar,
  onDeleteMemberAvatar,
}) => {
  const effectiveRoomKey = roomKey ?? activeRoomId ?? 'living-room';
  const [itemsPanelOpen, setItemsPanelOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [avatarPanelOpen, setAvatarPanelOpen] = useState(false);
  const [avatarDraftPreview, setAvatarDraftPreview] = useState<HumanAppearanceTraits | null>(null);

  useEffect(() => {
    if (pendingItemName) {
      setSelectedItemId(null);
    }
  }, [pendingItemName]);

  useEffect(() => {
    if (selectedItemId && !placedItems.some((item) => item.id === selectedItemId)) {
      setSelectedItemId(null);
    }
  }, [placedItems, selectedItemId]);

  const selectedItem = selectedItemId
    ? placedItems.find((item) => item.id === selectedItemId) ?? null
    : null;
  const [behavior, setBehavior] = useState<SandboxBehaviorConfig>(() =>
    activePet
      ? mapBehaviorToSandbox(activePet)
      : {
          energyStyle: 'balanced',
          socialStyle: 'curious',
          idleHabit: 'wander',
          signatureQuirks: ['head_tilt', 'tail_wag', 'quick_bounce'],
        },
  );

  const [customization, setCustomization] = useState<PetSandboxCustomization>(() =>
    loadSavedCustomization(),
  );
  const [activeTab, setActiveTab] = useState<DeckTabId>('care');
  const [sleepLightsOff, setSleepLightsOff] = useState(false);
  const [activeAction, setActiveAction] = useState<{ walk: boolean; bath: boolean }>({
    walk: false,
    bath: false,
  });
  const [traitsOpen, setTraitsOpen] = useState(false);
  const [soundMuted, setSoundMuted] = useState(() => retroAudio.isMuted());
  const [voiceSize, setVoiceSize] = useState(() =>
    voiceStyleToSize(loadSavedCustomization().look.voice),
  );
  const [activeTestSound, setActiveTestSound] = useState<DogSoundType | null>(null);
  const [soundTestEvent, setSoundTestEvent] = useState<SoundTestEvent | null>(null);
  const [resetViewNonce, setResetViewNonce] = useState(0);
  const [weatherMode, setWeatherMode] = useState<WeatherMode>('clear');
  const [roomStatus, setRoomStatus] = useState(
    isMemberRoom ? 'MEMBER ROOM' : 'WANDERING ROOM',
  );
  const [actionEvent, setActionEvent] = useState<SandboxActionEvent | null>(null);
  const [habitHistory, setHabitHistory] = useState<PetHabitHistory | null>(null);

  const habitPetId = activePet?.id ?? '__sandbox__';
  const lastActiveLampRef = useRef<Exclude<LampStyle, 'off'>>(
    customization.decor.lamp === 'off' ? 'cream' : customization.decor.lamp,
  );

  // Load IndexedDB habit history for zero-LLM local instinct layer
  useEffect(() => {
    let mounted = true;
    getHabitHistory(habitPetId)
      .then((history) => {
        if (mounted) setHabitHistory(history);
      })
      .catch(() => {
        // IndexedDB unavailable; instincts fall back cleanly to live room context
      });
    return () => {
      mounted = false;
    };
  }, [habitPetId]);

  const currentPeriod = (): HabitPeriod => {
    if (customization.house.timeLighting === 'morning') return 'morning';
    if (customization.house.timeLighting === 'evening') return 'evening';
    if (customization.house.timeLighting === 'night') return 'night';
    if (customization.house.timeLighting === 'day') return 'afternoon';
    const hour = new Date().getHours();
    if (hour >= 6 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 20) return 'evening';
    return 'night';
  };

  const logHabit = (
    action: HabitActionType,
    period: HabitPeriod = currentPeriod(),
    weather: WeatherMode = weatherMode,
    lampOn: boolean = customization.decor.lamp !== 'off',
  ) => {
    recordHabitEvent(habitPetId, { action, period, weather, lampOn })
      .then((updated) => {
        setHabitHistory(updated);
      })
      .catch(() => {
        // Ignore storage write errors cleanly so gameplay is never interrupted
      });
  };

  // Persist user's DECOR, HOUSE, and LOOK choices cleanly in localStorage
  useEffect(() => {
    saveCustomization(customization);
    if (customization.decor.lamp !== 'off') {
      lastActiveLampRef.current = customization.decor.lamp;
    }
  }, [customization]);

  const appliedPetIdRef = useRef<string | null>(null);

  // Apply newly created or loaded pet's behavior profile and parametric appearance once per pet ID
  useEffect(() => {
    if (!activePet || appliedPetIdRef.current === activePet.id) return;
    appliedPetIdRef.current = activePet.id;
    setBehavior(mapBehaviorToSandbox(activePet));
    const safeAppearance = sanitizeAppearanceParams(activePet.appearance);
    if (safeAppearance) {
      setCustomization((prev) => ({
        ...prev,
        look: { ...prev.look, ...safeAppearance },
      }));
      const nextVoiceSize = voiceStyleToSize(safeAppearance.voice);
      setVoiceSize(nextVoiceSize);
      retroAudio.setVoiceSize(nextVoiceSize);
    }
    if (isMemberRoom) return;
    setRoomStatus(
      activePet.behavior.analysisSource === 'local-motion'
        ? `${activePet.name.toUpperCase()} READY (LOCAL)`
        : `${activePet.name.toUpperCase()} READY`,
    );
  }, [activePet, isMemberRoom]);

  // Keep Web Audio pitch synced with saved LOOK voice on initial mount
  useEffect(() => {
    retroAudio.setVoiceSize(voiceSize);
  }, [voiceSize]);

  // Cleanly unlock Web Audio API on the very first user tap for mobile Safari & Chrome
  useEffect(() => {
    const unlockOnce = () => {
      retroAudio.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
    window.addEventListener('touchstart', unlockOnce, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('touchstart', unlockOnce);
    };
  }, []);

  const lastThumbTapAtRef = useRef(0);
  const lastSoundTestTapAtRef = useRef(0);

  const handleToggleSound = () => {
    const nextMuted = !soundMuted;
    retroAudio.setMuted(nextMuted);
    setSoundMuted(nextMuted);
    if (!nextMuted) {
      retroAudio.playLampClick(true);
    }
  };

  const handleChangeVoiceSize = (nextSize: number) => {
    setVoiceSize(nextSize);
    retroAudio.setVoiceSize(nextSize);
    const mappedStyle = voiceSizeToStyle(nextSize);
    setCustomization((prev) =>
      prev.look.voice === mappedStyle
        ? prev
        : { ...prev, look: { ...prev.look, voice: mappedStyle } },
    );
  };

  const handleTestSound = (type: DogSoundType) => {
    const now = performance.now();
    if (now - lastSoundTestTapAtRef.current < 240) return;
    lastSoundTestTapAtRef.current = now;

    if (soundMuted) {
      retroAudio.setMuted(false);
      setSoundMuted(false);
    }
    retroAudio.unlock();
    const played = retroAudio.playDogVocal(type, true);
    if (!played) return;

    setActiveTestSound(type);
    setSoundTestEvent((prev) => ({
      type,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  };

  const handleCareClick = (id: SandboxActionId) => {
    const now = performance.now();
    if (now - lastThumbTapAtRef.current < 260) return;
    lastThumbTapAtRef.current = now;

    if (id === 'sleep') {
      setSleepLightsOff((prev) => {
        const next = !prev;
        if (next) logHabit('sleep');
        return next;
      });
      return;
    }

    if (sleepLightsOff && (id === 'feed' || id === 'play' || id === 'walk' || id === 'bath')) {
      setSleepLightsOff(false);
    }

    logHabit(id);
    setActionEvent((prev) => ({
      type: id,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  };

  const handleDecorClick = (id: DecorActionId) => {
    const now = performance.now();
    if (now - lastThumbTapAtRef.current < 200) return;
    lastThumbTapAtRef.current = now;

    setCustomization((prev) => {
      const nextDecor = { ...prev.decor };
      if (id === 'bed') {
        nextDecor.bed = cycleValue(BED_ORDER, prev.decor.bed);
        setRoomStatus(`BED: ${nextDecor.bed.toUpperCase()}`);
      } else if (id === 'rug') {
        nextDecor.rug = cycleValue(RUG_ORDER, prev.decor.rug);
        setRoomStatus(`RUG: ${nextDecor.rug.toUpperCase()}`);
      } else if (id === 'lamp') {
        nextDecor.lamp = cycleValue(LAMP_ORDER, prev.decor.lamp);
        retroAudio.playLampClick(nextDecor.lamp !== 'off');
        logHabit('lamp_toggle', currentPeriod(), weatherMode, nextDecor.lamp !== 'off');
        setRoomStatus(
          nextDecor.lamp === 'off' ? 'LAMP OFF' : `LAMP: ${nextDecor.lamp.toUpperCase()}`,
        );
      } else if (id === 'plant') {
        nextDecor.plant = cycleValue(PLANT_ORDER, prev.decor.plant);
        if (nextDecor.plant !== 'off') retroAudio.playRustle();
        setRoomStatus(`PLANT: ${nextDecor.plant.toUpperCase()}`);
      } else if (id === 'poster') {
        nextDecor.poster = cycleValue(POSTER_ORDER, prev.decor.poster);
        setRoomStatus(`POSTER: ${nextDecor.poster.toUpperCase()}`);
      } else if (id === 'bowl') {
        nextDecor.bowl = cycleValue(BOWL_ORDER, prev.decor.bowl);
        setRoomStatus(`BOWL: ${nextDecor.bowl.toUpperCase()}`);
      }
      return { ...prev, decor: nextDecor };
    });
  };

  const handleHouseClick = (id: HouseActionId) => {
    const now = performance.now();
    if (now - lastThumbTapAtRef.current < 200) return;
    lastThumbTapAtRef.current = now;

    if (id === 'reset') {
      setSleepLightsOff(false);
      setCustomization((prev) => ({
        ...prev,
        decor: { ...DEFAULT_CUSTOMIZATION.decor },
        house: { ...DEFAULT_CUSTOMIZATION.house },
      }));
      retroAudio.playLampClick(true);
      setRoomStatus('ROOM RESET');
      return;
    }

    setCustomization((prev) => {
      if (id === 'theme') {
        const nextTheme = cycleValue(THEME_ORDER, prev.house.theme);
        const preset = ROOM_THEME_PRESETS[nextTheme];
        if (sleepLightsOff) setSleepLightsOff(false);
        setRoomStatus(`THEME: ${preset.label}`);
        return {
          ...prev,
          decor: { ...prev.decor, ...preset.decor },
          house: { ...preset.house, theme: nextTheme },
        };
      }

      const nextHouse = { ...prev.house };
      if (id === 'walls') {
        nextHouse.walls = cycleValue(WALL_ORDER, prev.house.walls);
        setRoomStatus(`WALLS: ${nextHouse.walls.toUpperCase()}`);
      } else if (id === 'floor') {
        nextHouse.floor = cycleValue(FLOOR_ORDER, prev.house.floor);
        setRoomStatus(`FLOOR: ${nextHouse.floor.toUpperCase()}`);
      } else if (id === 'window') {
        nextHouse.windowWeather = cycleValue(WINDOW_WEATHER_ORDER, prev.house.windowWeather);
        retroAudio.playWindowToggle();
        logHabit('weather_toggle');
        setRoomStatus(`WINDOW: ${nextHouse.windowWeather.toUpperCase()}`);
      } else if (id === 'time') {
        if (sleepLightsOff) setSleepLightsOff(false);
        nextHouse.timeLighting = cycleValue(TIME_LIGHTING_ORDER, prev.house.timeLighting);
        setRoomStatus(`TIME: ${nextHouse.timeLighting.toUpperCase()}`);
      }
      return { ...prev, house: nextHouse };
    });
  };

  const handleLookClick = (id: LookActionId) => {
    const now = performance.now();
    if (now - lastThumbTapAtRef.current < 220) return;
    lastThumbTapAtRef.current = now;

    if (id === 'voice') {
      const nextVoice = cycleValue(VOICE_ORDER, customization.look.voice);
      const nextSize = voiceStyleToSize(nextVoice);
      setVoiceSize(nextSize);
      retroAudio.setVoiceSize(nextSize);
      setCustomization((prev) => ({
        ...prev,
        look: { ...prev.look, voice: nextVoice },
      }));

      if (soundMuted) {
        retroAudio.setMuted(false);
        setSoundMuted(false);
      }
      retroAudio.unlock();
      const played = retroAudio.playDogVocal('bark', true);
      if (played) {
        setSoundTestEvent((prev) => ({
          type: 'bark',
          nonce: (prev?.nonce ?? 0) + 1,
        }));
      }
      setRoomStatus(
        nextVoice === 'big'
          ? 'VOICE: BIG DOG'
          : nextVoice === 'puppy'
            ? 'VOICE: PUPPY'
            : 'VOICE: MEDIUM',
      );
      return;
    }

    setCustomization((prev) => {
      const nextLook = { ...prev.look };
      if (id === 'coat') {
        nextLook.coat = cycleValue(COAT_ORDER, prev.look.coat);
        setRoomStatus(`COAT: ${nextLook.coat.toUpperCase()}`);
      } else if (id === 'ears') {
        nextLook.ears = cycleValue(EAR_ORDER, prev.look.ears);
        setRoomStatus(`EARS: ${nextLook.ears.toUpperCase()}`);
      } else if (id === 'tail') {
        nextLook.tail = cycleValue(TAIL_ORDER, prev.look.tail);
        setRoomStatus(`TAIL: ${nextLook.tail.toUpperCase()}`);
      } else if (id === 'collar') {
        nextLook.collar = cycleValue(COLLAR_ORDER, prev.look.collar);
        setRoomStatus(`COLLAR: ${nextLook.collar.toUpperCase()}`);
      } else if (id === 'size') {
        nextLook.size = cycleValue(SIZE_ORDER, prev.look.size);
        setRoomStatus(`SIZE: ${nextLook.size.toUpperCase()}`);
      }
      return { ...prev, look: nextLook };
    });
  };

  const handleToggleLampFromRoom = () => {
    setCustomization((prev) => ({
      ...prev,
      decor: {
        ...prev.decor,
        lamp: prev.decor.lamp === 'off' ? lastActiveLampRef.current : 'off',
      },
    }));
  };

  const handleCycleWeatherFromRoom = () => {
    setCustomization((prev) => {
      const nextWeather = cycleValue(WINDOW_WEATHER_ORDER, prev.house.windowWeather);
      setRoomStatus(`WINDOW: ${nextWeather.toUpperCase()}`);
      return {
        ...prev,
        house: { ...prev.house, windowWeather: nextWeather },
      };
    });
  };

  const decorButtons: {
    id: DecorActionId;
    label: string;
    value: string;
    Icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'bed', label: 'BED', value: customization.decor.bed.toUpperCase(), Icon: PixelBedIcon },
    { id: 'rug', label: 'RUG', value: customization.decor.rug.toUpperCase(), Icon: PixelRugIcon },
    { id: 'lamp', label: 'LAMP', value: customization.decor.lamp.toUpperCase(), Icon: PixelLampIcon },
    { id: 'plant', label: 'PLANT', value: customization.decor.plant.toUpperCase(), Icon: PixelPlantIcon },
    { id: 'poster', label: 'POSTER', value: customization.decor.poster.toUpperCase(), Icon: PixelPosterIcon },
    { id: 'bowl', label: 'BOWL', value: customization.decor.bowl.toUpperCase(), Icon: PixelBowlIcon },
  ];

  const houseButtons: {
    id: HouseActionId;
    label: string;
    value: string;
    Icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'walls', label: 'WALLS', value: customization.house.walls.toUpperCase(), Icon: PixelWallsIcon },
    { id: 'floor', label: 'FLOOR', value: customization.house.floor.toUpperCase(), Icon: PixelFloorIcon },
    {
      id: 'window',
      label: 'WINDOW',
      value: customization.house.windowWeather.toUpperCase(),
      Icon: PixelWindowIcon,
    },
    {
      id: 'time',
      label: 'TIME',
      value: customization.house.timeLighting.toUpperCase(),
      Icon: PixelTimeClockIcon,
    },
    {
      id: 'theme',
      label: 'THEME',
      value: customization.house.theme.toUpperCase(),
      Icon: PixelThemeSparkIcon,
    },
    { id: 'reset', label: 'RESET', value: 'DEFAULTS', Icon: PixelResetRoomIcon },
  ];

  const lookButtons: {
    id: LookActionId;
    label: string;
    value: string;
    Icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'coat', label: 'COAT', value: customization.look.coat.toUpperCase(), Icon: PixelCoatBrushIcon },
    { id: 'ears', label: 'EARS', value: customization.look.ears.toUpperCase(), Icon: PixelEarsIcon },
    { id: 'tail', label: 'TAIL', value: customization.look.tail.toUpperCase(), Icon: PixelTailIcon },
    { id: 'collar', label: 'COLLAR', value: customization.look.collar.toUpperCase(), Icon: PixelCollarIcon },
    { id: 'size', label: 'SIZE', value: customization.look.size.toUpperCase(), Icon: PixelSizeScaleIcon },
    {
      id: 'voice',
      label: 'VOICE',
      value: customization.look.voice === 'big' ? 'BIG DOG' : customization.look.voice.toUpperCase(),
      Icon: PixelVoiceBarkIcon,
    },
  ];

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col relative overflow-hidden">
      {/* Edge-to-Edge 3D Voxel Diorama Room */}
      <section
        aria-label={isMemberRoom ? 'Member pixel room' : 'Living pixel room'}
        className="flex-1 min-h-0 w-full relative overflow-hidden"
      >
        <SandboxRoomCanvas
          key={effectiveRoomKey}
          roomKey={effectiveRoomKey}
          showPet={!isMemberRoom}
          roomColorOverrides={roomColorOverrides}
          memberAvatarTraits={
            isMemberRoom ? (avatarDraftPreview ?? memberAvatarTraits) : null
          }
          avatarFocus={avatarPanelOpen && isMemberRoom}
          behavior={behavior}
          customization={customization}
          habitHistory={habitHistory}
          sleepLightsOff={isMemberRoom ? false : sleepLightsOff}
          actionEvent={isMemberRoom ? null : actionEvent}
          soundTestEvent={isMemberRoom ? null : soundTestEvent}
          resetViewNonce={resetViewNonce}
          onStatusChange={setRoomStatus}
          onWeatherChange={setWeatherMode}
          onActiveActionChange={setActiveAction}
          onToggleLampFromRoom={handleToggleLampFromRoom}
          onCycleWeatherFromRoom={handleCycleWeatherFromRoom}
          onHabitEvent={isMemberRoom ? undefined : logHabit}
          placedItems={placedItems}
          placementActive={Boolean(pendingItemName)}
          onPlaceOnFloor={onPlaceOnFloor}
          onSelectPlacedItem={(itemId) => {
            setItemsPanelOpen(false);
            setSelectedItemId(itemId);
          }}
        />

        {/* Minimal Floating Top Bar */}
        <header className="absolute inset-x-0 top-0 z-20 pointer-events-none px-3 pt-[max(10px,env(safe-area-inset-top))] flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5 min-w-0">
            {onBackFromPersonalRoom ? (
              <button
                type="button"
                onClick={onBackFromPersonalRoom}
                aria-label="Back to family list"
                title="Back"
                className="pixel-btn-surface min-h-[38px] min-w-[38px] flex items-center justify-center border-2 border-[#1d1b18] text-[#1d1b18] cursor-pointer shrink-0"
              >
                <PixelBackIcon className="w-4 h-4" />
              </button>
            ) : null}
            <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] px-2.5 min-h-[38px] flex items-center min-w-0">
              <h1 className="font-pixel-display text-xs sm:text-sm tracking-wider text-[#1d1b18] truncate">
                {roomOwnerName
                  ? roomOwnerName.toUpperCase()
                  : activePet
                    ? activePet.name.toUpperCase()
                    : 'PIXI'}
              </h1>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            {onOpenSettings ? (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Open settings"
                title="Settings"
                className="pixel-btn-surface min-h-[38px] min-w-[38px] flex items-center justify-center border-2 border-[#1d1b18] text-[#1d1b18] cursor-pointer"
              >
                <PixelGearIcon className="w-4 h-4" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={soundMuted ? 'Unmute 8-bit sound' : 'Mute 8-bit sound'}
              aria-pressed={!soundMuted}
              title={soundMuted ? 'Sound Off' : 'Sound On'}
              className={`min-h-[38px] min-w-[38px] flex items-center justify-center border-2 border-[#1d1b18] cursor-pointer ${
                soundMuted
                  ? 'pixel-btn-surface text-[#575045]'
                  : 'bg-[#1d1b18] text-[#f6f2e8]'
              }`}
            >
              {soundMuted ? (
                <PixelSpeakerOffIcon className="w-4 h-4" />
              ) : (
                <PixelSpeakerOnIcon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setResetViewNonce((n) => n + 1)}
              aria-label="Reset 3D camera view"
              title="Reset View"
              className="pixel-btn-surface min-h-[38px] min-w-[38px] flex items-center justify-center border-2 border-[#1d1b18] text-[#1d1b18] cursor-pointer"
            >
              <PixelResetViewIcon className="w-4 h-4" />
            </button>

            {isMemberRoom ? (
              <>
                {onSaveMemberAvatar ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedItemId(null);
                      setItemsPanelOpen(false);
                      const nextOpen = !avatarPanelOpen;
                      setAvatarPanelOpen(nextOpen);
                      if (nextOpen) {
                        setAvatarDraftPreview(
                          memberAvatarTraits ? { ...memberAvatarTraits } : { ...DEFAULT_HUMAN_TRAITS },
                        );
                      } else {
                        setAvatarDraftPreview(null);
                      }
                    }}
                    className={`min-h-[38px] px-2.5 flex items-center border-2 border-[#1d1b18] font-pixel-display text-[9px] cursor-pointer shrink-0 whitespace-nowrap ${
                      avatarPanelOpen
                        ? 'bg-[#1d1b18] text-[#f6f2e8]'
                        : 'pixel-btn-surface text-[#1d1b18]'
                    }`}
                  >
                    AVATAR
                  </button>
                ) : null}
                {onOpenMemberChat ? (
                  <button
                    type="button"
                    onClick={onOpenMemberChat}
                    className="pixel-btn-surface min-h-[38px] px-2.5 flex items-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer shrink-0"
                  >
                    <PixelChatNavIcon className="w-3.5 h-3.5" />
                    <span>CHAT</span>
                  </button>
                ) : null}
              </>
            ) : (
              <button
                type="button"
                onClick={() => setTraitsOpen((prev) => !prev)}
                aria-expanded={traitsOpen}
                className={`min-h-[38px] px-2.5 flex items-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[9px] cursor-pointer shrink-0 ${
                  traitsOpen
                    ? 'bg-[#1d1b18] text-[#f6f2e8]'
                    : 'pixel-btn-surface'
                }`}
              >
                <PixelSlidersIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">TEST TRAITS</span>
                <span className="sm:hidden">TRAITS</span>
              </button>
            )}
          </div>
        </header>

        {/* Minimal Floating Room Status Readout */}
        <div className="absolute bottom-2 left-3 z-10 pointer-events-none bg-[#f6f2e8] border-2 border-[#1d1b18] px-2 py-0.5 max-w-[calc(100%-120px)]">
          <span className="font-pixel-display text-[7px] text-[#1d1b18] uppercase block truncate">
            {weatherMode} · {roomStatus}
          </span>
        </div>

        {/* Minimal Placement Mode Prompt */}
        {pendingItemName ? (
          <div className="absolute bottom-9 inset-x-3 z-20 flex items-center justify-between gap-2 bg-[#f4b41b] border-2 border-[#1d1b18] px-2.5 py-2">
            <span className="font-pixel-display text-[8px] text-[#1d1b18] uppercase truncate">
              TAP FLOOR TO PLACE: {pendingItemName}
            </span>
            {onCancelPlacement ? (
              <button
                type="button"
                onClick={onCancelPlacement}
                className="bg-[#f6f2e8] border-2 border-[#1d1b18] px-2 py-1 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer shrink-0"
              >
                CANCEL
              </button>
            ) : null}
          </div>
        ) : avatarPanelOpen && isMemberRoom && onSaveMemberAvatar && onDeleteMemberAvatar ? (
          <AvatarSetupPanel
            memberName={roomOwnerName ?? 'MEMBER'}
            initialTraits={memberAvatarTraits}
            onChangePreview={setAvatarDraftPreview}
            onSave={async (traits) => {
              await onSaveMemberAvatar(traits);
              setAvatarDraftPreview(null);
            }}
            onDelete={async () => {
              await onDeleteMemberAvatar();
              setAvatarDraftPreview(null);
            }}
            onClose={() => {
              setAvatarDraftPreview(null);
              setAvatarPanelOpen(false);
            }}
          />
        ) : selectedItem && onDeletePlacedItem && onSaveItemStory ? (
          <ItemStoryPanel
            item={selectedItem}
            onClose={() => setSelectedItemId(null)}
            onSaveStory={onSaveItemStory}
            onDeleteItem={(id) => {
              onDeletePlacedItem(id);
              setSelectedItemId(null);
            }}
          />
        ) : placedItems.length > 0 && onDeletePlacedItem ? (
          <div className="absolute bottom-2 right-3 z-20 flex flex-col items-end gap-1.5">
            {itemsPanelOpen ? (
              <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-2 w-[210px] max-h-[150px] overflow-y-auto flex flex-col gap-1.5">
                {placedItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 bg-white border border-[#1d1b18] px-2 py-1"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setItemsPanelOpen(false);
                        setSelectedItemId(item.id);
                      }}
                      className="font-pixel-body text-base leading-none text-[#1d1b18] truncate text-left flex-1 cursor-pointer"
                    >
                      {item.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePlacedItem(item.id)}
                      className="bg-[#b93524] text-white px-1.5 py-0.5 font-pixel-display text-[7px] cursor-pointer shrink-0"
                    >
                      DEL
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => setItemsPanelOpen((prev) => !prev)}
              className="pixel-btn-surface min-h-[28px] px-2 font-pixel-display text-[7px] text-[#1d1b18] cursor-pointer"
            >
              {itemsPanelOpen ? 'HIDE' : `ITEMS (${placedItems.length})`}
            </button>
          </div>
        ) : null}
      </section>

      {/* Scrollable Pixel Room Switcher */}
      {switcherItems && switcherItems.length > 0 && onSelectRoom ? (
        <nav
          aria-label="Room switcher"
          className="w-full shrink-0 bg-[#1d1b18] border-t-2 border-[#1d1b18] overflow-x-auto"
        >
          <div className="flex items-stretch gap-[2px] min-w-max">
            {switcherItems.map((item) => {
              const isActive = (activeRoomId ?? effectiveRoomKey) === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectRoom(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-h-[40px] px-3.5 flex items-center justify-center font-pixel-display text-[9px] tracking-wider uppercase whitespace-nowrap shrink-0 cursor-pointer select-none transition-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#f6f2e8] ${
                    isActive
                      ? 'bg-[#1d1b18] text-[#f6f2e8]'
                      : 'bg-[#d5cdba] text-[#575045] hover:bg-[#eae4d3]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      ) : null}

      {/* Bottom Tab Strip + Edge-to-Edge 3x2 Pixel Thumb Deck (Living Room only) */}
      {!isMemberRoom && (
      <section
        aria-label="Pet deck controls"
        className={`w-full shrink-0 bg-[#f6f2e8] ${
          hasBottomNav ? '' : 'pb-[env(safe-area-inset-bottom)]'
        }`}
      >
        {/* Slim 34px Pixel Tab Strip seamlessly fused to deck below */}
        <div
          role="tablist"
          aria-label="Deck categories"
          className="grid grid-cols-4 gap-[2px] w-full bg-[#1d1b18] pt-[2px]"
        >
          {DECK_TABS.map(({ id, label }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(id)}
                className={`h-[32px] px-1 flex items-center justify-center font-pixel-display text-[9px] tracking-wider uppercase whitespace-nowrap cursor-pointer select-none transition-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1d1b18] ${
                  isActive
                    ? 'bg-[#f6f2e8] text-[#1d1b18] pb-[2px] -mb-[2px] relative z-10'
                    : 'bg-[#d5cdba] text-[#575045] hover:bg-[#eae4d3]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Swappable 3x2 Grid */}
        <div
          role="tabpanel"
          aria-label={`${activeTab} controls`}
          className="grid grid-cols-3 grid-rows-2 gap-[2px] w-full bg-[#1d1b18] border-t-2 border-[#1d1b18]"
        >
          {activeTab === 'care' &&
            CARE_ACTIONS.map(({ id, label, Icon }) => {
              const isToggled =
                (id === 'sleep' && sleepLightsOff) ||
                (id === 'walk' && activeAction.walk) ||
                (id === 'bath' && activeAction.bath);

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleCareClick(id)}
                  aria-pressed={id === 'sleep' || id === 'walk' ? isToggled : undefined}
                  className={`min-h-[58px] sm:min-h-[66px] px-1 py-1.5 flex flex-col items-center justify-center gap-1 cursor-pointer select-none transition-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1d1b18] active:bg-[#1d1b18] active:text-[#f6f2e8] active:[&>*]:translate-y-[2px] ${
                    isToggled
                      ? 'bg-[#1d1b18] text-[#f6f2e8]'
                      : 'bg-[#f6f2e8] text-[#1d1b18] hover:bg-white'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="font-pixel-display text-[9px] sm:text-[10px] tracking-wide leading-none whitespace-nowrap">
                    {label}
                  </span>
                </button>
              );
            })}

          {activeTab === 'decor' &&
            decorButtons.map(({ id, label, value, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => handleDecorClick(id)}
                className="min-h-[58px] sm:min-h-[66px] px-1 py-1.5 flex flex-col items-center justify-center gap-1 bg-[#f6f2e8] text-[#1d1b18] hover:bg-white cursor-pointer select-none transition-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1d1b18] active:bg-[#1d1b18] active:text-[#f6f2e8] active:[&>span.sub-val]:text-[#d5cdba] active:[&>*]:translate-y-[2px]"
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="font-pixel-display text-[9px] sm:text-[10px] tracking-wide leading-none whitespace-nowrap">
                  {label}
                </span>
                <span className="sub-val font-pixel-display text-[7px] text-[#575045] leading-none whitespace-nowrap">
                  {value}
                </span>
              </button>
            ))}

          {activeTab === 'house' &&
            houseButtons.map(({ id, label, value, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => handleHouseClick(id)}
                className="min-h-[58px] sm:min-h-[66px] px-1 py-1.5 flex flex-col items-center justify-center gap-1 bg-[#f6f2e8] text-[#1d1b18] hover:bg-white cursor-pointer select-none transition-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1d1b18] active:bg-[#1d1b18] active:text-[#f6f2e8] active:[&>span.sub-val]:text-[#d5cdba] active:[&>*]:translate-y-[2px]"
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="font-pixel-display text-[9px] sm:text-[10px] tracking-wide leading-none whitespace-nowrap">
                  {label}
                </span>
                <span className="sub-val font-pixel-display text-[7px] text-[#575045] leading-none whitespace-nowrap">
                  {value}
                </span>
              </button>
            ))}

          {activeTab === 'look' &&
            lookButtons.map(({ id, label, value, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => handleLookClick(id)}
                className="min-h-[58px] sm:min-h-[66px] px-1 py-1.5 flex flex-col items-center justify-center gap-1 bg-[#f6f2e8] text-[#1d1b18] hover:bg-white cursor-pointer select-none transition-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1d1b18] active:bg-[#1d1b18] active:text-[#f6f2e8] active:[&>span.sub-val]:text-[#d5cdba] active:[&>*]:translate-y-[2px]"
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="font-pixel-display text-[9px] sm:text-[10px] tracking-wide leading-none whitespace-nowrap">
                  {label}
                </span>
                <span className="sub-val font-pixel-display text-[7px] text-[#575045] leading-none whitespace-nowrap">
                  {value}
                </span>
              </button>
            ))}
        </div>
      </section>
      )}

      {!isMemberRoom && (
        <TestTraitsDrawer
          isOpen={traitsOpen}
          behavior={behavior}
          voiceSize={voiceSize}
          activeTestSound={activeTestSound}
          onChangeBehavior={setBehavior}
          onChangeVoiceSize={handleChangeVoiceSize}
          onTestSound={handleTestSound}
          onClose={() => setTraitsOpen(false)}
          onBackToUploadSetup={onBackToUploadSetup}
        />
      )}
    </div>
  );
};
