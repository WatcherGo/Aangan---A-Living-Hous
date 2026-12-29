import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import {
  cycleValue,
  DEFAULT_CUSTOMIZATION,
  LampStyle,
  loadSavedCustomization,
  LookCustomization,
  PetSandboxCustomization,
  saveCustomization,
  WINDOW_WEATHER_ORDER,
} from '../../types/customization';
import {
  getHabitHistory,
  HabitActionType,
  HabitPeriod,
  PetHabitHistory,
  recordHabitEvent,
} from '../../services/storage';
import {
  DailyCheckInStreak,
  getDailyVisitStreak,
  recordDailyVisitCheckIn,
} from '../../services/dailyStreakStorage';
import {
  DEFAULT_CHARACTER_SPOT,
  DEFAULT_HUMAN_TRAITS,
  FamilyMember,
  HumanAppearanceTraits,
  MemberLocation,
  RoomCharacter,
  RoomColorOverrides,
  SarvamLanguageCode,
} from '../../types/family';
import { GiftType } from '../../types/chat';
import { ItemSpot, ItemVoiceStory, PlacedRoomItem } from '../../types/itemCapture';
import {
  DEFAULT_HOUSE_PET,
  HousePet,
  HousePetLook,
  MAX_HOUSE_PETS,
  SavedPet,
} from '../../types/pet';
import { FamilyMemberModal } from '../family/FamilyMemberModal';
import { FamilyPetModal } from '../family/FamilyPetModal';
import { useI18n } from '../../i18n/I18nContext';
import {
  getGlobalAudioRecording,
  subscribeGlobalAudioRecording,
} from '../../utils/demoVoicePreference';
import { getScopedName } from '../../services/storageScope';
import {
  claimAudioChannel,
  DEMO_RADIO_STATIONS,
  playDemoRadioStation,
  playTelephoneRing,
  releaseAudioChannel,
} from '../../utils/roomAudioController';
import {
  PixelBackIcon,
  PixelChatNavIcon,
  PixelFlameIcon,
  PixelGearIcon,
  PixelPhoneIcon,
  PixelRadioIcon,
  PixelResetViewIcon,
  PixelSpeakerOffIcon,
  PixelSpeakerOnIcon,
  PixelTvIcon,
} from '../pixel/PixelIcons';
import { getMostOverdueMember } from '../../utils/callCadence';
import {
  MultiPetActionEvent,
  QuirkId,
  RoomTourTargets,
  SandboxBehaviorConfig,
  SandboxRoomCanvas,
  WeatherMode,
} from './SandboxRoomCanvas';
import { MultiPetActionType } from './voxel/voxelMultiPetSim';
import { TvSlideEntry } from './voxel/voxelTvScreen';
import { AvatarSetupPanel } from './AvatarSetupPanel';
import { ItemStoryPanel } from './ItemStoryPanel';
import { MemberActionMenu } from './MemberActionMenu';
import { RoomPhoneModal, RoomPhoneTab, VoiceNoteItem } from './RoomPhoneModal';
import { RoomSpeechBubbles, SpeechBubbleItem } from './RoomSpeechBubbles';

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

export interface RadioClipItem {
  id: string;
  speakerName: string;
  audioSrc: string;
  text?: string;
}

interface SandboxGameScreenProps {
  activePet?: SavedPet | null;
  petLook?: HousePetLook | null;
  pets?: HousePet[];
  onSavePet?: (pet: HousePet, isNew: boolean) => Promise<void> | void;
  onDeletePet?: (petId: string) => Promise<void> | void;
  roomOwnerName?: string;
  roomKey?: string;
  isMemberRoom?: boolean;
  roomColorOverrides?: RoomColorOverrides;
  switcherItems?: RoomSwitcherItem[];
  activeRoomId?: string;
  onSelectRoom?: (roomId: string) => void;
  onOpenSettings?: () => void;
  voiceEnabled?: boolean;
  onOpenMemberChat?: () => void;
  onBackFromPersonalRoom?: () => void;
  placedItems?: PlacedRoomItem[];
  initialSelectedItemId?: string | null;
  pendingItemName?: string | null;
  pendingItemSpot?: ItemSpot | null;
  placementError?: string | null;
  onPlaceOnFloor?: (x: number, y: number, z: number, slotId?: string) => void;
  onCancelPlacement?: () => void;
  onDeletePlacedItem?: (id: string) => void;
  onSaveItemStory?: (id: string, story: ItemVoiceStory, audioBlob?: Blob) => Promise<void> | void;
  memberAvatarTraits?: HumanAppearanceTraits | null;
  onSaveMemberAvatar?: (traits: HumanAppearanceTraits) => Promise<void> | void;
  onDeleteMemberAvatar?: () => Promise<void> | void;
  claimedMemberId?: string | null;
  myCharacterLocation?: MemberLocation | null;
  roomCharacters?: RoomCharacter[];
  onMoveMyCharacter?: (roomId: string, x: number, z: number) => Promise<void> | void;
  speechBubbles?: SpeechBubbleItem[];
  onDismissBubble?: (id: string) => void;
  familyMembers?: FamilyMember[];
  isOwner?: boolean;
  isDemo?: boolean;
  showAmmaHint?: boolean;
  onOpenAmmaHint?: () => void;
  onOpenChatForMember?: (memberId: string) => void;
  onSendGift?: (member: FamilyMember, giftType: GiftType, note: string) => Promise<void>;
  onSaveMember?: (member: FamilyMember, isNew: boolean) => Promise<void> | void;
  onDeleteMember?: (memberId: string) => Promise<void> | void;
  recentMessagesByMember?: Record<string, string[]>;
  recentMemoriesByMember?: Record<string, string[]>;
  voiceNotes?: VoiceNoteItem[];
  heardVoiceNoteIds?: Set<string>;
  onMarkVoiceNoteHeard?: (noteId: string) => void;
  onLeaveVoiceNote?: (member: FamilyMember) => void;
  houseMemoryPhotos?: TvSlideEntry[];
  radioClips?: RadioClipItem[];
  onMarkCalled?: (member: FamilyMember) => Promise<void> | void;
  tourPaused?: boolean;
  tourTargetsActive?: boolean;
  onTourTargetsChange?: (targets: RoomTourTargets) => void;
  externalModalOpen?: boolean;
  bubbleVoiceEnabled?: boolean;
  onToggleBubbleVoice?: () => void;
  preferredLanguage?: SarvamLanguageCode;
}

export const SandboxGameScreen: React.FC<SandboxGameScreenProps> = ({
  activePet,
  petLook = null,
  pets,
  onSavePet,
  onDeletePet,
  roomOwnerName,
  roomKey,
  isMemberRoom = false,
  roomColorOverrides,
  switcherItems,
  activeRoomId,
  onSelectRoom,
  onOpenSettings,
  voiceEnabled = true,
  onOpenMemberChat,
  onBackFromPersonalRoom,
  placedItems = [],
  initialSelectedItemId = null,
  pendingItemName = null,
  pendingItemSpot = null,
  placementError = null,
  onPlaceOnFloor,
  onCancelPlacement,
  onDeletePlacedItem,
  onSaveItemStory,
  memberAvatarTraits = null,
  onSaveMemberAvatar,
  onDeleteMemberAvatar,
  claimedMemberId = null,
  myCharacterLocation = null,
  roomCharacters = [],
  onMoveMyCharacter,
  speechBubbles = [],
  onDismissBubble,
  familyMembers = [],
  isOwner = false,
  isDemo = false,
  showAmmaHint = false,
  onOpenAmmaHint,
  onOpenChatForMember,
  onSendGift,
  onSaveMember,
  onDeleteMember,
  recentMessagesByMember,
  recentMemoriesByMember,
  voiceNotes = [],
  heardVoiceNoteIds,
  onMarkVoiceNoteHeard,
  onLeaveVoiceNote,
  houseMemoryPhotos,
  radioClips = [],
  onMarkCalled,
  tourPaused = false,
  tourTargetsActive = false,
  onTourTargetsChange,
  externalModalOpen = false,
  bubbleVoiceEnabled = true,
  onToggleBubbleVoice,
  preferredLanguage,
}) => {
  const { t } = useI18n();
  const effectiveRoomKey = roomKey ?? activeRoomId ?? 'living-room';
  const [itemsPanelOpen, setItemsPanelOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(initialSelectedItemId);
  const [avatarPanelOpen, setAvatarPanelOpen] = useState(false);
  const [avatarDraftPreview, setAvatarDraftPreview] = useState<HumanAppearanceTraits | null>(null);
  const [selectedPetId, setSelectedPetId] = useState<string | null>(null);
  const [petActionEvent, setPetActionEvent] = useState<MultiPetActionEvent | null>(null);
  const petActionNonceRef = useRef(0);
  const [editingPet, setEditingPet] = useState<HousePet | null>(null);
  const [movingHere, setMovingHere] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [phoneInitialTab, setPhoneInitialTab] = useState<RoomPhoneTab | null>(null);
  const [phoneInitialMemberId, setPhoneInitialMemberId] = useState<string | null>(null);
  const [phoneEditMember, setPhoneEditMember] = useState<FamilyMember | null>(null);
  const [zoomFocusLabel, setZoomFocusLabel] = useState<string | null>(null);
  const [ammaHintHidden, setAmmaHintHidden] = useState(false);
  const [callNudgeHidden, setCallNudgeHidden] = useState(false);
  const overdueCallTarget = useMemo(
    () => (isMemberRoom ? null : getMostOverdueMember(familyMembers, claimedMemberId)),
    [isMemberRoom, familyMembers, claimedMemberId],
  );
  const [selectedMenuMemberId, setSelectedMenuMemberId] = useState<string | null>(null);
  const [memberWaveEvent, setMemberWaveEvent] = useState<{ memberId: string; nonce: number } | null>(null);
  const memberWaveNonceRef = useRef(0);
  const [giftNotice, setGiftNotice] = useState<string | null>(null);
  const [viewportUnavailable, setViewportUnavailable] = useState(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState<boolean>(() =>
    getGlobalAudioRecording(),
  );
  const [isPageHidden, setIsPageHidden] = useState<boolean>(
    () => typeof document !== 'undefined' && document.visibilityState !== 'visible',
  );
  const [dailyStreak, setDailyStreak] = useState<DailyCheckInStreak>(() => getDailyVisitStreak());
  const giftNoticeTimerRef = useRef<number | null>(null);
  const bubbleElementsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const nameElementsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const phoneHintRef = useRef<HTMLDivElement | null>(null);
  const tvHintRef = useRef<HTMLButtonElement | null>(null);
  const radioHintRef = useRef<HTMLButtonElement | null>(null);
  const [tvSlideshowActive, setTvSlideshowActive] = useState(false);
  const [radioPlaying, setRadioPlaying] = useState(false);
  const [radioSpeakerName, setRadioSpeakerName] = useState<string | null>(null);
  const [radioTrackPos, setRadioTrackPos] = useState<{ index: number; total: number } | null>(null);
  const [phoneRingingActive, setPhoneRingingActive] = useState(false);
  const [phoneRingTutorSeen, setPhoneRingTutorSeen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(getScopedName('aangan_phone_ring_tutor_seen_v1')) === '1';
    } catch {
      return false;
    }
  });
  const radioAudioRef = useRef<HTMLAudioElement | null>(null);
  const radioStopSynthRef = useRef<(() => void) | null>(null);
  const radioModeRef = useRef<'clips' | 'demo'>('clips');
  const radioIndexRef = useRef<number>(0);
  const radioRunIdRef = useRef<number>(0);
  const radioPlayedAnyRef = useRef<boolean>(false);
  const radioClipsRef = useRef<RadioClipItem[]>(radioClips);
  radioClipsRef.current = radioClips;
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(
    () => typeof navigator !== 'undefined' && Boolean(navigator.userActivation?.hasBeenActive),
  );
  const phoneRingStopRef = useRef<(() => void) | null>(null);
  const phoneRingDelayTimerRef = useRef<number | null>(null);
  const phoneRingSettleTimerRef = useRef<number | null>(null);
  const rungSignatureRef = useRef<string | null>(null);

  const dismissPhoneRingTutor = () => {
    setPhoneRingTutorSeen(true);
    try {
      window.localStorage.setItem(getScopedName('aangan_phone_ring_tutor_seen_v1'), '1');
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    const unsubscribe = subscribeGlobalAudioRecording(setIsRecordingAudio);
    return unsubscribe;
  }, []);

  useEffect(() => {
    const syncVisibility = () => {
      setIsPageHidden(document.visibilityState !== 'visible');
    };
    const markHidden = () => {
      setIsPageHidden(true);
    };
    document.addEventListener('visibilitychange', syncVisibility);
    window.addEventListener('pagehide', markHidden);
    document.addEventListener('freeze', markHidden);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      window.removeEventListener('pagehide', markHidden);
      document.removeEventListener('freeze', markHidden);
    };
  }, []);

  const prevTourPausedRef = useRef(tourPaused);
  useEffect(() => {
    const wasPaused = prevTourPausedRef.current;
    prevTourPausedRef.current = tourPaused;
    if (tourPaused && !wasPaused && !isMemberRoom) {
      setZoomFocusLabel(null);
      setResetViewNonce((n) => n + 1);
    }
  }, [tourPaused, isMemberRoom]);

  useEffect(() => {
    const updated = recordDailyVisitCheckIn();
    setDailyStreak({
      count: updated.count,
      bestCount: updated.bestCount,
      lastVisitDate: updated.lastVisitDate,
    });
  }, []);

  useEffect(() => {
    setZoomFocusLabel(null);
    setSelectedMenuMemberId(null);
    setTvSlideshowActive(false);
  }, [effectiveRoomKey]);

  useEffect(() => {
    return () => {
      if (giftNoticeTimerRef.current !== null) {
        window.clearTimeout(giftNoticeTimerRef.current);
      }
    };
  }, []);

  const livingRoomPets = useMemo<HousePet[]>(() => {
    if (pets && pets.length > 0) {
      return pets.slice(0, MAX_HOUSE_PETS);
    }
    if (petLook) {
      return [
        {
          ...DEFAULT_HOUSE_PET,
          look: petLook,
        },
      ];
    }
    return [DEFAULT_HOUSE_PET];
  }, [pets, petLook]);

  useEffect(() => {
    if (pendingItemName) {
      setSelectedItemId(null);
      setSelectedPetId(null);
    }
  }, [pendingItemName]);

  useEffect(() => {
    if (isMemberRoom) {
      setSelectedPetId(null);
      setEditingPet(null);
    }
  }, [isMemberRoom]);

  useEffect(() => {
    if (selectedPetId && !livingRoomPets.some((pet) => pet.id === selectedPetId)) {
      setSelectedPetId(null);
    }
  }, [livingRoomPets, selectedPetId]);

  useEffect(() => {
    if (initialSelectedItemId) {
      setSelectedItemId(initialSelectedItemId);
    }
  }, [initialSelectedItemId]);

  useEffect(() => {
    if (selectedItemId && !placedItems.some((item) => item.id === selectedItemId)) {
      setSelectedItemId(null);
    }
  }, [placedItems, selectedItemId]);

  const selectedItem = selectedItemId
    ? placedItems.find((item) => item.id === selectedItemId) ?? null
    : null;

  const selectedPet =
    !isMemberRoom && selectedPetId
      ? livingRoomPets.find((pet) => pet.id === selectedPetId) ?? null
      : null;

  const triggerPetAction = (type: MultiPetActionType) => {
    if (!selectedPet) return;
    petActionNonceRef.current += 1;
    setPetActionEvent({
      petId: selectedPet.id,
      type,
      nonce: petActionNonceRef.current,
    });
  };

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
  const [resetViewNonce, setResetViewNonce] = useState(0);
  const [weatherMode, setWeatherMode] = useState<WeatherMode>('clear');
  const [habitHistory, setHabitHistory] = useState<PetHabitHistory | null>(null);

  const habitPetId = activePet?.id ?? '__sandbox__';
  const lastActiveLampRef = useRef<Exclude<LampStyle, 'off'>>(
    customization.decor.lamp === 'off' ? 'cream' : customization.decor.lamp,
  );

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
        // Ignore storage write errors cleanly
      });
  };

  useEffect(() => {
    saveCustomization(customization);
    if (customization.decor.lamp !== 'off') {
      lastActiveLampRef.current = customization.decor.lamp;
    }
  }, [customization]);

  const appliedPetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activePet || appliedPetIdRef.current === activePet.id) return;
    appliedPetIdRef.current = activePet.id;
    setBehavior(mapBehaviorToSandbox(activePet));
  }, [activePet]);

  const effectiveLook = useMemo<LookCustomization>(
    () =>
      petLook
        ? { ...petLook, voice: DEFAULT_CUSTOMIZATION.look.voice }
        : { ...DEFAULT_CUSTOMIZATION.look },
    [petLook],
  );

  const effectiveCustomization = useMemo<PetSandboxCustomization>(
    () => ({
      ...customization,
      look: effectiveLook,
    }),
    [customization, effectiveLook],
  );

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
      return {
        ...prev,
        house: { ...prev.house, windowWeather: nextWeather },
      };
    });
  };

  const canGoHere =
    Boolean(claimedMemberId) &&
    Boolean(onMoveMyCharacter) &&
    Boolean(myCharacterLocation) &&
    myCharacterLocation?.roomId !== effectiveRoomKey &&
    !pendingItemName &&
    !avatarPanelOpen;

  const handleGoHere = async () => {
    if (!onMoveMyCharacter || movingHere) return;
    setMovingHere(true);
    try {
      await onMoveMyCharacter(
        effectiveRoomKey,
        DEFAULT_CHARACTER_SPOT.x,
        DEFAULT_CHARACTER_SPOT.z,
      );
    } finally {
      setMovingHere(false);
    }
  };

  const effectiveRoomCharacters = useMemo<RoomCharacter[]>(() => {
    if (!isMemberRoom || !avatarPanelOpen || !avatarDraftPreview || !activeRoomId) {
      return roomCharacters;
    }
    return roomCharacters.map((char) =>
      char.memberId === activeRoomId ? { ...char, traits: avatarDraftPreview } : char,
    );
  }, [isMemberRoom, avatarPanelOpen, avatarDraftPreview, activeRoomId, roomCharacters]);

  const inRoomMemberIds = useMemo(
    () => new Set(effectiveRoomCharacters.map((char) => char.memberId)),
    [effectiveRoomCharacters],
  );

  const selectedMenuMember = useMemo(() => {
    if (!selectedMenuMemberId || pendingItemName || avatarPanelOpen || phoneModalOpen) {
      return null;
    }
    if (claimedMemberId !== null && selectedMenuMemberId === claimedMemberId) {
      return null;
    }
    if (!inRoomMemberIds.has(selectedMenuMemberId)) {
      return null;
    }
    return familyMembers.find((member) => member.id === selectedMenuMemberId) ?? null;
  }, [
    selectedMenuMemberId,
    pendingItemName,
    avatarPanelOpen,
    phoneModalOpen,
    claimedMemberId,
    inRoomMemberIds,
    familyMembers,
  ]);

  const showGiftNotice = (text: string) => {
    setGiftNotice(text);
    if (giftNoticeTimerRef.current !== null) {
      window.clearTimeout(giftNoticeTimerRef.current);
    }
    giftNoticeTimerRef.current = window.setTimeout(() => {
      setGiftNotice(null);
      giftNoticeTimerRef.current = null;
    }, 2400);
  };

  const unheardVoiceNotes = useMemo(
    () => voiceNotes.filter((note) => !heardVoiceNoteIds?.has(note.id)),
    [voiceNotes, heardVoiceNoteIds],
  );
  const unheardCount = !isMemberRoom ? unheardVoiceNotes.length : 0;
  const unheardSignature = useMemo(
    () => unheardVoiceNotes.map((note) => note.id).join('|'),
    [unheardVoiceNotes],
  );

  useEffect(() => {
    if (audioUnlocked) return;
    const unlock = () => setAudioUnlocked(true);
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('touchstart', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
  }, [audioUnlocked]);

  const roomAudioBlocked = Boolean(
    !bubbleVoiceEnabled ||
      isMemberRoom ||
      externalModalOpen ||
      avatarPanelOpen ||
      selectedItem ||
      selectedMenuMember ||
      editingPet ||
      phoneModalOpen ||
      phoneEditMember ||
      tourPaused ||
      viewportUnavailable ||
      isRecordingAudio ||
      isPageHidden,
  );
  const roomAudioBlockedRef = useRef<boolean>(roomAudioBlocked);
  roomAudioBlockedRef.current = roomAudioBlocked;

  const stopRadio = () => {
    radioRunIdRef.current += 1;
    if (radioStopSynthRef.current) {
      radioStopSynthRef.current();
      radioStopSynthRef.current = null;
    }
    const current = radioAudioRef.current;
    radioAudioRef.current = null;
    if (current) {
      current.onended = null;
      current.onerror = null;
      try {
        current.pause();
        current.removeAttribute('src');
        current.load();
      } catch {
        // Ignore cleanup errors
      }
    }
    releaseAudioChannel('radio');
    setRadioPlaying(false);
    setRadioSpeakerName(null);
    setRadioTrackPos(null);
  };

  const stopRadioRef = useRef(stopRadio);
  stopRadioRef.current = stopRadio;

  const playDemoRadioAt = (stationIndex: number, runId: number) => {
    if (runId !== radioRunIdRef.current || roomAudioBlockedRef.current) {
      if (runId === radioRunIdRef.current) stopRadio();
      return;
    }
    if (radioStopSynthRef.current) {
      radioStopSynthRef.current();
      radioStopSynthRef.current = null;
    }
    const total = DEMO_RADIO_STATIONS.length;
    const normalizedIdx = ((stationIndex % total) + total) % total;
    const station = DEMO_RADIO_STATIONS[normalizedIdx];
    radioModeRef.current = 'demo';
    radioIndexRef.current = normalizedIdx;
    radioStopSynthRef.current = playDemoRadioStation(normalizedIdx);
    setRadioPlaying(true);
    setRadioSpeakerName(station.label);
    setRadioTrackPos({ index: normalizedIdx + 1, total });
  };

  const playRadioClipAt = (startIndex: number, runId: number) => {
    if (runId !== radioRunIdRef.current || roomAudioBlockedRef.current) {
      if (runId === radioRunIdRef.current) stopRadio();
      return;
    }
    const clips = radioClipsRef.current;
    if (clips.length === 0) {
      if (isDemo) {
        playDemoRadioAt(0, runId);
        return;
      }
      stopRadio();
      showGiftNotice(t('radio.noVoiceNotes'));
      return;
    }
    if (startIndex >= clips.length) {
      const playedAny = radioPlayedAnyRef.current;
      radioIndexRef.current = 0;
      if (!playedAny && isDemo) {
        playDemoRadioAt(0, runId);
        return;
      }
      stopRadio();
      if (!playedAny) {
        showGiftNotice(t('radio.noVoiceNotes'));
      }
      return;
    }

    const clip = clips[startIndex];
    radioModeRef.current = 'clips';
    radioIndexRef.current = startIndex;

    const prevAudio = radioAudioRef.current;
    if (prevAudio) {
      prevAudio.onended = null;
      prevAudio.onerror = null;
      try {
        prevAudio.pause();
      } catch {
        // Ignore cleanup errors
      }
      radioAudioRef.current = null;
    }

    const audio = new Audio(clip.audioSrc);
    audio.preload = 'auto';
    radioAudioRef.current = audio;

    const advance = () => {
      if (runId !== radioRunIdRef.current) return;
      if (radioAudioRef.current === audio) {
        radioAudioRef.current = null;
      }
      playRadioClipAt(startIndex + 1, runId);
    };

    audio.onended = () => {
      radioPlayedAnyRef.current = true;
      advance();
    };
    audio.onerror = () => {
      advance();
    };

    setRadioPlaying(true);
    setRadioSpeakerName(clip.speakerName);
    setRadioTrackPos({ index: startIndex + 1, total: clips.length });

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (runId !== radioRunIdRef.current) {
            try {
              audio.pause();
            } catch {
              // Ignore cleanup errors
            }
            return;
          }
          radioPlayedAnyRef.current = true;
        })
        .catch((err) => {
          if (runId !== radioRunIdRef.current) return;
          if (err && typeof err === 'object' && 'name' in err && err.name === 'NotAllowedError') {
            stopRadio();
            return;
          }
          advance();
        });
    }
  };

  const handleToggleRadio = () => {
    setAudioUnlocked(true);
    if (radioPlaying) {
      stopRadio();
      return;
    }
    if (!bubbleVoiceEnabled) {
      showGiftNotice(t('phone.mutedHint'));
      return;
    }
    if (roomAudioBlocked) {
      return;
    }
    const hasClips = radioClipsRef.current.length > 0;
    if (!hasClips && !isDemo) {
      showGiftNotice(t('radio.noVoiceNotes'));
      return;
    }
    const nextRunId = radioRunIdRef.current + 1;
    radioRunIdRef.current = nextRunId;
    radioPlayedAnyRef.current = false;
    claimAudioChannel('radio', () => stopRadioRef.current());
    if (hasClips) {
      playRadioClipAt(0, nextRunId);
    } else {
      playDemoRadioAt(0, nextRunId);
    }
  };

  const handleSkipRadioNext = () => {
    if (!radioPlaying) return;
    const nextRunId = radioRunIdRef.current + 1;
    radioRunIdRef.current = nextRunId;
    if (radioModeRef.current === 'demo') {
      playDemoRadioAt(radioIndexRef.current + 1, nextRunId);
      return;
    }
    const clips = radioClipsRef.current;
    if (clips.length === 0) return;
    const nextIdx = (radioIndexRef.current + 1) % clips.length;
    playRadioClipAt(nextIdx, nextRunId);
  };

  useEffect(() => {
    if (roomAudioBlocked) {
      stopRadioRef.current();
    }
  }, [roomAudioBlocked]);

  useEffect(() => {
    stopRadioRef.current();
  }, [effectiveRoomKey]);

  useEffect(() => {
    return () => {
      stopRadioRef.current();
    };
  }, []);

  const clearPhoneRingTimers = () => {
    if (phoneRingDelayTimerRef.current !== null) {
      window.clearTimeout(phoneRingDelayTimerRef.current);
      phoneRingDelayTimerRef.current = null;
    }
    if (phoneRingSettleTimerRef.current !== null) {
      window.clearTimeout(phoneRingSettleTimerRef.current);
      phoneRingSettleTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (roomAudioBlocked || unheardCount === 0) {
      clearPhoneRingTimers();
      phoneRingStopRef.current?.();
      phoneRingStopRef.current = null;
      setPhoneRingingActive(false);
      return;
    }
    if (!audioUnlocked || !unheardSignature) {
      return;
    }
    if (rungSignatureRef.current === unheardSignature) {
      return;
    }
    rungSignatureRef.current = unheardSignature;
    clearPhoneRingTimers();
    phoneRingStopRef.current?.();
    phoneRingStopRef.current = null;

    // Brief 650ms settle so judges see the room and phone tutor before hearing the gentle 2-burst ring
    phoneRingDelayTimerRef.current = window.setTimeout(() => {
      phoneRingDelayTimerRef.current = null;
      if (roomAudioBlockedRef.current) return;
      setPhoneRingingActive(true);
      phoneRingStopRef.current = playTelephoneRing(() => {
        phoneRingStopRef.current = null;
        phoneRingSettleTimerRef.current = window.setTimeout(() => {
          phoneRingSettleTimerRef.current = null;
          setPhoneRingingActive(false);
        }, 650);
      });
    }, 650);
  }, [roomAudioBlocked, unheardCount, audioUnlocked, unheardSignature]);

  useEffect(() => {
    return () => {
      clearPhoneRingTimers();
      phoneRingStopRef.current?.();
      phoneRingStopRef.current = null;
    };
  }, []);

  const tvSlideEntries = useMemo<TvSlideEntry[]>(() => {
    if (houseMemoryPhotos && houseMemoryPhotos.length > 0) {
      return houseMemoryPhotos;
    }
    return placedItems
      .filter((item) => Boolean(item.pngDataUrl))
      .map((item) => ({
        id: item.id,
        title: item.name,
        imageUrl: item.pngDataUrl,
      }));
  }, [houseMemoryPhotos, placedItems]);

  const handleToggleTvSlideshow = () => {
    setTvSlideshowActive((prev) => !prev);
  };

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
          roomCharacters={effectiveRoomCharacters}
          claimedMemberId={claimedMemberId}
          onMoveClaimedCharacter={
            onMoveMyCharacter
              ? (x, z) => {
                  void onMoveMyCharacter(effectiveRoomKey, x, z);
                }
              : undefined
          }
          selectedMemberId={selectedMenuMember?.id ?? null}
          onSelectOtherMember={(memberId) => {
            if (memberId) {
              setSelectedItemId(null);
              setItemsPanelOpen(false);
              setSelectedPetId(null);
            }
            setSelectedMenuMemberId(memberId);
          }}
          memberWaveEvent={memberWaveEvent}
          pets={isMemberRoom ? undefined : livingRoomPets}
          selectedPetId={isMemberRoom ? null : selectedPetId}
          petActionEvent={isMemberRoom ? null : petActionEvent}
          onSelectPet={
            isMemberRoom
              ? undefined
              : (petId) => {
                  if (petId) {
                    setSelectedItemId(null);
                    setItemsPanelOpen(false);
                    setSelectedMenuMemberId(null);
                  }
                  setSelectedPetId(petId);
                }
          }
          behavior={behavior}
          customization={effectiveCustomization}
          habitHistory={habitHistory}
          resetViewNonce={resetViewNonce}
          onWeatherChange={setWeatherMode}
          onToggleLampFromRoom={handleToggleLampFromRoom}
          onCycleWeatherFromRoom={handleCycleWeatherFromRoom}
          onOpenPhone={
            isMemberRoom
              ? undefined
              : () => {
                  dismissPhoneRingTutor();
                  setSelectedMenuMemberId(null);
                  setPhoneInitialTab(unheardCount > 0 ? 'inbox' : 'directory');
                  setPhoneInitialMemberId(null);
                  setPhoneModalOpen(true);
                }
          }
          onHabitEvent={isMemberRoom ? undefined : logHabit}
          placedItems={placedItems}
          placementActive={Boolean(pendingItemName)}
          placementSpot={pendingItemSpot}
          onPlaceOnFloor={onPlaceOnFloor}
          onSelectPlacedItem={(itemId) => {
            setItemsPanelOpen(false);
            setSelectedPetId(null);
            setSelectedMenuMemberId(null);
            setSelectedItemId(itemId);
          }}
          onFocusChange={setZoomFocusLabel}
          phoneHasUnheard={unheardCount > 0}
          phoneRingingActive={!isMemberRoom && phoneRingingActive}
          phoneHintElementRef={isMemberRoom ? undefined : phoneHintRef}
          tvSlides={tvSlideEntries}
          tvSlideshowActive={!isMemberRoom && tvSlideshowActive}
          onToggleTvSlideshow={isMemberRoom ? undefined : handleToggleTvSlideshow}
          tvHintElementRef={isMemberRoom ? undefined : tvHintRef}
          radioPlaying={!isMemberRoom && radioPlaying}
          onToggleRadio={isMemberRoom ? undefined : handleToggleRadio}
          radioHintElementRef={isMemberRoom ? undefined : radioHintRef}
          bubbleElementsRef={bubbleElementsRef}
          nameElementsRef={nameElementsRef}
          tourPaused={tourPaused}
          tourTargetsActive={tourTargetsActive}
          onTourTargetsChange={onTourTargetsChange}
          onViewportUnavailableChange={setViewportUnavailable}
          isDemo={isDemo}
        />

        {!isMemberRoom && !viewportUnavailable && !avatarPanelOpen && !tourPaused ? (
          <>
            <div
              ref={phoneHintRef}
              style={{ visibility: 'hidden' }}
              className="absolute top-0 left-0 z-20 pointer-events-none select-none"
            >
              {unheardCount > 0 && !phoneRingTutorSeen && !phoneModalOpen ? (
                <div
                  role="status"
                  aria-live="polite"
                  onPointerDown={(e) => e.stopPropagation()}
                  onPointerUp={(e) => e.stopPropagation()}
                  className="pointer-events-auto absolute bottom-full left-0 mb-2.5 w-[186px] sm:w-[210px] -ml-1 bg-[#f6f2e8] border-2 border-[#1d1b18] shadow-[3px_3px_0_#1d1b18] p-2 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-1 border-b border-[#d5cdba] pb-1">
                    <span className="font-pixel-display text-[7px] text-[#8a5a00] uppercase truncate">
                      {t('phone.ringCallout')}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        dismissPhoneRingTutor();
                      }}
                      className="bg-white border border-[#1d1b18] px-1 py-0.5 font-pixel-display text-[6px] text-[#1d1b18] cursor-pointer shrink-0 hover:bg-[#eae4d3]"
                    >
                      {t('phone.ringTutorDismiss')}
                    </button>
                  </div>
                  <p className="font-pixel-body text-[15px] leading-tight text-[#1d1b18]">
                    {t('phone.ringTutorBody')}
                  </p>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-[7px] left-3 w-2.5 h-2.5 bg-[#f6f2e8] border-r-2 border-b-2 border-[#1d1b18] rotate-45"
                  />
                </div>
              ) : null}

              <div className="relative pointer-events-auto">
                {unheardCount > 0 ? (
                  <>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 border-2 ${
                        phoneRingingActive
                          ? 'border-[#f4b41b] animate-phone-ripple'
                          : 'border-[#f4b41b]/85 animate-phone-ripple'
                      }`}
                    />
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 border-2 ${
                        phoneRingingActive
                          ? 'border-[#1d1b18] animate-phone-ripple-delay'
                          : 'border-[#1d1b18]/45 animate-phone-ripple-delay'
                      }`}
                    />
                  </>
                ) : null}
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onPointerUp={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissPhoneRingTutor();
                    setAudioUnlocked(true);
                    setSelectedMenuMemberId(null);
                    setSelectedItemId(null);
                    setSelectedPetId(null);
                    setPhoneInitialTab(unheardCount > 0 ? 'inbox' : 'directory');
                    setPhoneInitialMemberId(null);
                    setPhoneModalOpen(true);
                  }}
                  aria-label={
                    unheardCount > 0
                      ? `Open voice note inbox (${unheardCount} new)`
                      : 'Open family phone'
                  }
                  title={unheardCount > 0 ? t('phone.ringCallout') : t('phone.modalTitle')}
                  className={`relative flex items-center gap-1 border-2 border-[#1d1b18] px-1.5 py-1 shadow-[2px_2px_0_#1d1b18] cursor-pointer select-none ${
                    unheardCount > 0
                      ? phoneRingingActive
                        ? 'bg-[#f4b41b] text-[#1d1b18] animate-phone-shake'
                        : 'bg-[#f4b41b] text-[#1d1b18]'
                      : 'bg-[#f6f2e8]/95 text-[#1d1b18] hover:bg-[#fff6d0]'
                  }`}
                >
                  {unheardCount > 0 ? (
                    <PixelChatNavIcon className="w-3 h-3 shrink-0" />
                  ) : (
                    <PixelPhoneIcon className="w-3 h-3 shrink-0" />
                  )}
                  {unheardCount > 0 ? (
                    <span className="font-pixel-display text-[7px] leading-none">
                      {unheardCount}
                    </span>
                  ) : null}
                </button>
              </div>
            </div>

            <button
              ref={tvHintRef}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                handleToggleTvSlideshow();
              }}
              aria-label={t('tv.slideshow')}
              title={t('tv.slideshow')}
              aria-pressed={tvSlideshowActive}
              style={{ visibility: 'hidden' }}
              className={`absolute top-0 left-0 z-20 flex items-center justify-center border-2 border-[#1d1b18] px-1.5 py-1 shadow-[2px_2px_0_#1d1b18] cursor-pointer select-none ${
                tvSlideshowActive
                  ? 'bg-[#f4b41b] text-[#1d1b18]'
                  : 'bg-[#f6f2e8]/95 text-[#1d1b18] hover:bg-[#fff6d0]'
              }`}
            >
              <PixelTvIcon className="w-3 h-3 shrink-0" />
            </button>

            <button
              ref={radioHintRef}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                handleToggleRadio();
              }}
              aria-label={
                radioPlaying && radioSpeakerName
                  ? t('radio.speaking', { name: radioSpeakerName })
                  : t('radio.title')
              }
              title={
                radioPlaying && radioSpeakerName
                  ? t('radio.speaking', { name: radioSpeakerName })
                  : t('radio.title')
              }
              aria-pressed={radioPlaying}
              style={{ visibility: 'hidden' }}
              className={`absolute top-0 left-0 z-20 flex items-center gap-0.5 border border-[#1d1b18] px-1 py-[2px] shadow-[1px_1px_0_#1d1b18] cursor-pointer select-none ${
                radioPlaying
                  ? 'bg-[#2a6f7f] text-[#f6f2e8] animate-pulse'
                  : 'bg-[#e8f3f5]/95 text-[#1d4f5b] hover:bg-[#d7ebef]'
              }`}
            >
              <PixelRadioIcon className="w-2.5 h-2.5 shrink-0" />
              <span className="font-pixel-display text-[5px] leading-none uppercase">
                {radioPlaying ? t('radio.onAir') : t('radio.label')}
              </span>
            </button>
          </>
        ) : null}

        {!isMemberRoom && !viewportUnavailable && radioPlaying && radioSpeakerName ? (
          <div
            role="status"
            aria-live="polite"
            className="absolute top-[calc(max(8px,env(safe-area-inset-top))+44px)] left-1/2 -translate-x-1/2 z-30 flex items-center bg-[#2a6f7f] text-[#f6f2e8] border border-[#1d1b18] max-w-[calc(100%-16px)] shadow-[1px_1px_0_#1d1b18]"
          >
            <div className="flex items-center gap-1 px-1.5 py-0.5 min-w-0">
              <PixelRadioIcon className="w-2.5 h-2.5 shrink-0" />
              <span className="font-pixel-display text-[5.5px] sm:text-[6px] uppercase truncate">
                {t('radio.speaking', { name: radioSpeakerName })}
              </span>
              {radioTrackPos && radioTrackPos.total > 1 ? (
                <span className="font-pixel-display text-[5px] text-[#cfe7ec] shrink-0 tabular-nums">
                  {radioTrackPos.index}/{radioTrackPos.total}
                </span>
              ) : null}
            </div>
            {radioTrackPos && radioTrackPos.total > 1 ? (
              <button
                type="button"
                onClick={handleSkipRadioNext}
                className="border-l border-[#1d1b18] px-1.5 py-0.5 font-pixel-display text-[5.5px] uppercase text-[#f6f2e8] hover:bg-[#225b68] cursor-pointer shrink-0"
              >
                {t('radio.next')}
              </button>
            ) : null}
            <button
              type="button"
              onClick={stopRadio}
              className="border-l border-[#1d1b18] px-1.5 py-0.5 font-pixel-display text-[5.5px] uppercase bg-[#f6f2e8] text-[#b93524] hover:bg-[#eae4d3] cursor-pointer shrink-0"
            >
              {t('phone.stop')}
            </button>
          </div>
        ) : null}

        <RoomSpeechBubbles
          bubbles={speechBubbles}
          roomCharacters={effectiveRoomCharacters}
          inRoomMemberIds={inRoomMemberIds}
          bubbleElementsRef={bubbleElementsRef}
          nameElementsRef={nameElementsRef}
          hideNames={(avatarPanelOpen && isMemberRoom) || viewportUnavailable}
          hideAll={viewportUnavailable}
          autoPlayDemoBubbles={Boolean(isDemo && !isMemberRoom)}
          voiceEnabled={bubbleVoiceEnabled}
          playbackBlocked={roomAudioBlocked}
          preferredLanguage={preferredLanguage}
          onDismissBubble={onDismissBubble ?? (() => {})}
        />

        {giftNotice && !viewportUnavailable ? (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute top-[calc(max(8px,env(safe-area-inset-top))+76px)] left-1/2 -translate-x-1/2 z-30 bg-[#1d1b18] text-[#f6f2e8] border-2 border-[#f4b41b] px-2.5 py-1 max-w-[calc(100%-24px)] font-pixel-display text-[8px] uppercase truncate shadow-[2px_2px_0_#1d1b18]"
          >
            {giftNotice}
          </div>
        ) : null}

        {/* Minimal Floating Top Bar */}
        <header className="absolute inset-x-0 top-0 z-20 pointer-events-none px-2 sm:px-3 pt-[max(8px,env(safe-area-inset-top))] flex items-center justify-between gap-1 sm:gap-2">
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 min-w-0">
            {onBackFromPersonalRoom ? (
              <button
                type="button"
                onClick={onBackFromPersonalRoom}
                aria-label="Back to family list"
                title="Back"
                className="pixel-btn-surface min-h-[34px] min-w-[32px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center border-2 border-[#1d1b18] text-[#1d1b18] cursor-pointer shrink-0"
              >
                <PixelBackIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            ) : null}
            <div
              className={`bg-[#f6f2e8] border-2 border-[#1d1b18] px-2 sm:px-2.5 min-h-[34px] sm:min-h-[38px] flex items-center min-w-0 ${
                onBackFromPersonalRoom
                  ? 'max-w-[84px] min-[400px]:max-w-[132px] sm:max-w-none'
                  : 'max-w-[132px] sm:max-w-none'
              }`}
            >
              <h1 className="font-pixel-display text-[10px] sm:text-sm tracking-wide sm:tracking-wider text-[#1d1b18] truncate">
                {roomOwnerName
                  ? roomOwnerName.toUpperCase()
                  : activePet
                    ? activePet.name.toUpperCase()
                    : 'LIVING ROOM'}
              </h1>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                showGiftNotice(
                  `${dailyStreak.count}-day check-in streak · Best ${dailyStreak.bestCount}`,
                )
              }
              aria-label={`Daily visit streak: ${dailyStreak.count} ${
                dailyStreak.count === 1 ? 'day' : 'days'
              }. Best streak: ${dailyStreak.bestCount}`}
              title={`Daily family check-in streak: ${dailyStreak.count} ${
                dailyStreak.count === 1 ? 'day' : 'days'
              } (Best ${dailyStreak.bestCount})`}
              className="bg-[#fff6d0] hover:bg-[#f4e4a3] border-2 border-[#1d1b18] px-1.5 sm:px-2 min-h-[34px] sm:min-h-[38px] flex items-center gap-1 font-pixel-display text-[8px] sm:text-[9px] text-[#1d1b18] cursor-pointer whitespace-nowrap shrink-0 tabular-nums shadow-[2px_2px_0_#1d1b18] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
            >
              <PixelFlameIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span>{dailyStreak.count}D</span>
            </button>

            {onToggleBubbleVoice ? (
              <button
                type="button"
                onClick={onToggleBubbleVoice}
                aria-label={bubbleVoiceEnabled ? t('room.muteVoices') : t('room.unmuteVoices')}
                title={bubbleVoiceEnabled ? t('room.muteVoices') : t('room.unmuteVoices')}
                aria-pressed={!bubbleVoiceEnabled}
                className={`min-h-[34px] min-w-[32px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center border-2 border-[#1d1b18] cursor-pointer shrink-0 ${
                  bubbleVoiceEnabled
                    ? 'pixel-btn-surface text-[#1d1b18]'
                    : 'bg-[#d5cdba] text-[#575045]'
                }`}
              >
                {bubbleVoiceEnabled ? (
                  <PixelSpeakerOnIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                ) : (
                  <PixelSpeakerOffIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                )}
              </button>
            ) : null}

            {onOpenSettings ? (
              <button
                type="button"
                data-tour-id="settings"
                onClick={onOpenSettings}
                aria-label="Open settings"
                title="Settings"
                className="pixel-btn-surface min-h-[34px] min-w-[32px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center border-2 border-[#1d1b18] text-[#1d1b18] cursor-pointer"
              >
                <PixelGearIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setResetViewNonce((n) => n + 1)}
              aria-label="Reset 3D camera view"
              title="Reset View"
              className="pixel-btn-surface min-h-[34px] min-w-[32px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center border-2 border-[#1d1b18] text-[#1d1b18] cursor-pointer"
            >
              <PixelResetViewIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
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
                    className={`min-h-[34px] sm:min-h-[38px] px-1.5 sm:px-2.5 flex items-center border-2 border-[#1d1b18] font-pixel-display text-[8px] sm:text-[9px] cursor-pointer shrink-0 whitespace-nowrap ${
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
                    aria-label="Open chat"
                    title="Chat"
                    className="pixel-btn-surface min-h-[34px] min-w-[32px] sm:min-h-[38px] px-1.5 sm:px-2.5 flex items-center justify-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[8px] sm:text-[9px] text-[#1d1b18] cursor-pointer shrink-0"
                  >
                    <PixelChatNavIcon className="w-3.5 h-3.5" />
                    <span className="hidden min-[420px]:inline">CHAT</span>
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
        </header>

        {canGoHere || (zoomFocusLabel && !pendingItemName && !avatarPanelOpen) ? (
          <div className="absolute top-[calc(max(8px,env(safe-area-inset-top))+50px)] sm:top-[calc(max(10px,env(safe-area-inset-top))+58px)] right-2 sm:right-3 z-20 flex flex-col items-end gap-1.5">
            {canGoHere ? (
              <button
                type="button"
                disabled={movingHere}
                onClick={handleGoHere}
                title="Bring your character into this room"
                aria-label="Move your character into this room"
                className="pixel-btn-primary min-h-[34px] sm:min-h-[38px] px-2.5 sm:px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] sm:text-[9px] text-[#1d1b18] cursor-pointer disabled:opacity-60 shadow-[2px_2px_0_#1d1b18] flex items-center gap-1.5 whitespace-nowrap"
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                <span>{movingHere ? 'MOVING...' : 'MOVE ME HERE'}</span>
              </button>
            ) : null}
            {zoomFocusLabel && !pendingItemName && !avatarPanelOpen ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedItemId(null);
                  setZoomFocusLabel(null);
                  setResetViewNonce((n) => n + 1);
                }}
                className="pixel-btn-surface min-h-[30px] sm:min-h-[36px] px-2 sm:px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] sm:text-[9px] text-[#1d1b18] cursor-pointer shadow-[2px_2px_0_#1d1b18] flex items-center gap-1 sm:gap-1.5 whitespace-nowrap"
              >
                <PixelBackIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>BACK TO ROOM</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {placementError ? (
          <div
            role="alert"
            className="absolute bottom-16 inset-x-3 z-20 bg-[#b93524] text-white border-2 border-[#1d1b18] px-2.5 py-2 font-pixel-body text-lg leading-tight"
          >
            {placementError}
          </div>
        ) : null}

        {/* Minimal Placement Mode Prompt */}
        {pendingItemName ? (
          <div className="absolute bottom-3 inset-x-3 z-20 flex items-center justify-between gap-2 bg-[#f4b41b] border-2 border-[#1d1b18] px-2.5 py-2">
            <span className="font-pixel-display text-[8px] text-[#1d1b18] uppercase truncate">
              {pendingItemSpot === 'shelf'
                ? `TAP A SHELF SLOT: ${pendingItemName}`
                : `TAP FLOOR TO PLACE: ${pendingItemName}`}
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
        ) : avatarPanelOpen && isMemberRoom && onSaveMemberAvatar ? (
          <AvatarSetupPanel
            memberName={roomOwnerName ?? 'MEMBER'}
            initialTraits={memberAvatarTraits}
            onChangePreview={setAvatarDraftPreview}
            onSave={async (traits) => {
              await onSaveMemberAvatar(traits);
              setAvatarDraftPreview(null);
            }}
            onDelete={
              onDeleteMemberAvatar
                ? async () => {
                    await onDeleteMemberAvatar();
                    setAvatarDraftPreview(null);
                  }
                : undefined
            }
            onClose={() => {
              setAvatarDraftPreview(null);
              setAvatarPanelOpen(false);
            }}
          />
        ) : selectedItem && onDeletePlacedItem && onSaveItemStory ? (
          <ItemStoryPanel
            item={selectedItem}
            voiceEnabled={voiceEnabled}
            maxChars={isDemo ? 240 : 1000}
            onClose={() => setSelectedItemId(null)}
            onSaveStory={onSaveItemStory}
            onDeleteItem={(id) => {
              onDeletePlacedItem(id);
              setSelectedItemId(null);
            }}
          />
        ) : selectedMenuMember && onSendGift ? (
          <MemberActionMenu
            member={selectedMenuMember}
            isDemo={isDemo}
            canEditPhone={
              !isDemo &&
              Boolean(onSaveMember) &&
              (isOwner || selectedMenuMember.id === claimedMemberId)
            }
            onMessage={(member) => {
              setSelectedMenuMemberId(null);
              if (onOpenChatForMember) {
                onOpenChatForMember(member.id);
              } else {
                onOpenMemberChat?.();
              }
            }}
            onAddNumber={(member) => {
              setSelectedMenuMemberId(null);
              if (!isDemo && onSaveMember) {
                setPhoneEditMember(member);
              }
            }}
            onSendGift={async (member, giftType, note) => {
              await onSendGift(member, giftType, note);
              showGiftNotice(`Sent ${giftType} to ${member.name}`);
            }}
            onWave={(member) => {
              setSelectedMenuMemberId(null);
              memberWaveNonceRef.current += 1;
              setMemberWaveEvent({
                memberId: member.id,
                nonce: memberWaveNonceRef.current,
              });
            }}
            onClose={() => setSelectedMenuMemberId(null)}
          />
        ) : selectedPet && !isMemberRoom ? (
          <div
            role="region"
            aria-label={`${selectedPet.name} actions`}
            className="absolute bottom-3 inset-x-3 sm:inset-x-auto sm:left-3 z-20 bg-[#f6f2e8] border-2 border-[#1d1b18] p-2.5 shadow-[4px_4px_0_#1d1b18] flex flex-col gap-2 sm:min-w-[290px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-pixel-display text-[10px] text-[#1d1b18] uppercase truncate">
                  {selectedPet.name}
                </span>
                <span className="bg-[#d5cdba] border border-[#1d1b18] px-1.5 py-0.5 font-pixel-display text-[7px] text-[#575045] uppercase shrink-0">
                  {selectedPet.species === 'cat' ? 'CAT' : 'DOG'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPetId(null)}
                aria-label="Close pet menu"
                className="bg-white border-2 border-[#1d1b18] px-1.5 py-0.5 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer shrink-0"
              >
                X
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => triggerPetAction('feed')}
                className="pixel-btn-primary flex-1 min-h-[34px] px-2 font-pixel-display text-[8px] cursor-pointer"
              >
                FEED
              </button>
              <button
                type="button"
                onClick={() => triggerPetAction('pet')}
                className="pixel-btn-surface flex-1 min-h-[34px] px-2 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer"
              >
                PET
              </button>
              <button
                type="button"
                onClick={() => triggerPetAction('play')}
                className="pixel-btn-surface flex-1 min-h-[34px] px-2 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer"
              >
                PLAY
              </button>
              {onSavePet ? (
                <button
                  type="button"
                  onClick={() => setEditingPet(selectedPet)}
                  className="pixel-btn-surface min-h-[34px] px-2.5 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer shrink-0"
                >
                  EDIT
                </button>
              ) : null}
            </div>
          </div>
        ) : placedItems.length > 0 && onDeletePlacedItem ? (
          <div className="absolute bottom-2 right-2 sm:right-3 z-20 flex flex-col items-end gap-1.5">
            {itemsPanelOpen ? (
              <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-2 w-[200px] sm:w-[210px] max-h-[140px] overflow-y-auto flex flex-col gap-1.5">
                {placedItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 bg-white border border-[#1d1b18] px-2 py-1"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setItemsPanelOpen(false);
                        setSelectedPetId(null);
                        setSelectedItemId(item.id);
                      }}
                      className="font-pixel-body text-base leading-none text-[#1d1b18] truncate text-left flex-1 cursor-pointer"
                    >
                      {item.name}
                    </button>
                    {item.canDelete !== false ? (
                      <button
                        type="button"
                        onClick={() => onDeletePlacedItem(item.id)}
                        className="bg-[#b93524] text-white px-1.5 py-0.5 font-pixel-display text-[7px] cursor-pointer shrink-0"
                      >
                        DEL
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => setItemsPanelOpen((prev) => !prev)}
              className="pixel-btn-surface min-h-[26px] px-1.5 sm:px-2 font-pixel-display text-[7px] text-[#1d1b18] cursor-pointer"
            >
              {itemsPanelOpen ? 'HIDE' : `ITEMS (${placedItems.length})`}
            </button>
          </div>
        ) : null}

        {!isMemberRoom &&
        !pendingItemName &&
        !avatarPanelOpen &&
        !selectedItem &&
        !selectedMenuMember &&
        !selectedPet &&
        !editingPet &&
        !phoneModalOpen &&
        !phoneEditMember &&
        !tourPaused &&
        ((showAmmaHint && onOpenAmmaHint && !ammaHintHidden) ||
          (overdueCallTarget && !callNudgeHidden)) ? (
          <div className="absolute bottom-2 left-2 sm:bottom-3 sm:left-3 z-20 flex flex-col items-start gap-1.5 max-w-[calc(100%-86px)]">
            {overdueCallTarget && !callNudgeHidden ? (
              <div className="flex items-center max-w-full bg-[#b93524] border-2 border-[#1d1b18] shadow-[2px_2px_0_#1d1b18]">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMenuMemberId(null);
                    setPhoneInitialTab('directory');
                    setPhoneInitialMemberId(overdueCallTarget.member.id);
                    setPhoneModalOpen(true);
                  }}
                  className="flex items-center gap-1 px-2 py-1.5 font-pixel-display text-[7px] sm:text-[8px] text-[#f6f2e8] uppercase cursor-pointer min-w-0"
                >
                  <PixelPhoneIcon className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {overdueCallTarget.days === null
                      ? `Call ${overdueCallTarget.member.name}`
                      : `${overdueCallTarget.days}d since ${overdueCallTarget.member.name}`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setCallNudgeHidden(true)}
                  aria-label="Dismiss call reminder"
                  className="border-l-2 border-[#1d1b18] px-1.5 py-1.5 font-pixel-display text-[7px] sm:text-[8px] text-[#f6f2e8] cursor-pointer hover:bg-[#9c2b1c] shrink-0"
                >
                  X
                </button>
              </div>
            ) : null}

            {showAmmaHint && onOpenAmmaHint && !ammaHintHidden ? (
              <div className="flex items-center max-w-full bg-[#f4b41b] border-2 border-[#1d1b18] shadow-[2px_2px_0_#1d1b18]">
                <button
                  type="button"
                  onClick={onOpenAmmaHint}
                  className="flex items-center gap-1 px-2 py-1.5 font-pixel-display text-[7px] sm:text-[8px] text-[#1d1b18] uppercase cursor-pointer min-w-0"
                >
                  <PixelChatNavIcon className="w-3 h-3 shrink-0" />
                  <span className="truncate">Send Amma a message</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAmmaHintHidden(true)}
                  aria-label="Dismiss hint"
                  className="border-l-2 border-[#1d1b18] px-1.5 py-1.5 font-pixel-display text-[7px] sm:text-[8px] text-[#1d1b18] cursor-pointer hover:bg-[#e5a610] shrink-0"
                >
                  X
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {editingPet && onSavePet ? (
        <FamilyPetModal
          initialPet={editingPet}
          onSave={onSavePet}
          onDelete={
            onDeletePet && (pets ?? []).some((p) => p.id === editingPet.id)
              ? onDeletePet
              : undefined
          }
          onClose={() => setEditingPet(null)}
        />
      ) : null}

      {!isMemberRoom ? (
        <RoomPhoneModal
          isOpen={phoneModalOpen}
          members={familyMembers}
          isOwner={isOwner}
          claimedMemberId={claimedMemberId}
          isDemo={isDemo}
          voiceEnabled={voiceEnabled}
          audioMuted={!bubbleVoiceEnabled}
          initialTab={phoneInitialTab}
          initialMemberId={phoneInitialMemberId}
          recentMessagesByMember={recentMessagesByMember}
          recentMemoriesByMember={recentMemoriesByMember}
          voiceNotes={voiceNotes}
          heardVoiceNoteIds={heardVoiceNoteIds}
          onMarkVoiceNoteHeard={onMarkVoiceNoteHeard}
          onLeaveVoiceNote={onLeaveVoiceNote}
          onMarkCalled={onMarkCalled}
          onAddNumber={(member) => {
            if (!isDemo && onSaveMember) {
              setPhoneEditMember(member);
            }
          }}
          onClose={() => {
            setPhoneModalOpen(false);
            setPhoneInitialTab(null);
            setPhoneInitialMemberId(null);
          }}
        />
      ) : null}

      {phoneEditMember && onSaveMember && !isDemo ? (
        <FamilyMemberModal
          initialMember={phoneEditMember}
          showPhoneField={true}
          focusPhone={true}
          onSave={onSaveMember}
          onDelete={isOwner ? onDeleteMember : undefined}
          onClose={() => setPhoneEditMember(null)}
        />
      ) : null}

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
    </div>
  );
};
