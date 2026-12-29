import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  PixelBackIcon,
  PixelChatNavIcon,
  PixelFlameIcon,
  PixelGearIcon,
  PixelPhoneIcon,
  PixelResetViewIcon,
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
import { AvatarSetupPanel } from './AvatarSetupPanel';
import { ItemStoryPanel } from './ItemStoryPanel';
import { MemberActionMenu } from './MemberActionMenu';
import { RoomPhoneModal } from './RoomPhoneModal';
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
  onMarkCalled?: (member: FamilyMember) => Promise<void> | void;
  tourPaused?: boolean;
  tourTargetsActive?: boolean;
  onTourTargetsChange?: (targets: RoomTourTargets) => void;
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
  onMarkCalled,
  tourPaused = false,
  tourTargetsActive = false,
  onTourTargetsChange,
}) => {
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
  const [dailyStreak, setDailyStreak] = useState<DailyCheckInStreak>(() => getDailyVisitStreak());
  const giftNoticeTimerRef = useRef<number | null>(null);
  const bubbleElementsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const nameElementsRef = useRef<Map<string, HTMLDivElement>>(new Map());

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
                  setSelectedMenuMemberId(null);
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
          bubbleElementsRef={bubbleElementsRef}
          nameElementsRef={nameElementsRef}
          tourPaused={tourPaused}
          tourTargetsActive={tourTargetsActive}
          onTourTargetsChange={onTourTargetsChange}
          onViewportUnavailableChange={setViewportUnavailable}
          isDemo={isDemo}
        />

        <RoomSpeechBubbles
          bubbles={speechBubbles}
          roomCharacters={effectiveRoomCharacters}
          inRoomMemberIds={inRoomMemberIds}
          bubbleElementsRef={bubbleElementsRef}
          nameElementsRef={nameElementsRef}
          hideNames={(avatarPanelOpen && isMemberRoom) || viewportUnavailable}
          hideAll={viewportUnavailable}
          onDismissBubble={onDismissBubble ?? (() => {})}
        />

        {giftNotice && !viewportUnavailable ? (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute top-[calc(max(10px,env(safe-area-inset-top))+92px)] left-1/2 -translate-x-1/2 z-30 bg-[#1d1b18] text-[#f6f2e8] border-2 border-[#f4b41b] px-3 py-1.5 font-pixel-display text-[8px] uppercase whitespace-nowrap shadow-[2px_2px_0_#1d1b18]"
          >
            {giftNotice}
          </div>
        ) : null}

        {/* Minimal Floating Top Bar */}
        <header className="absolute inset-x-0 top-0 z-20 pointer-events-none px-2 sm:px-3 pt-[max(10px,env(safe-area-inset-top))] flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 min-w-0">
            {onBackFromPersonalRoom ? (
              <button
                type="button"
                onClick={onBackFromPersonalRoom}
                aria-label="Back to family list"
                title="Back"
                className="pixel-btn-surface min-h-[36px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center border-2 border-[#1d1b18] text-[#1d1b18] cursor-pointer shrink-0"
              >
                <PixelBackIcon className="w-4 h-4" />
              </button>
            ) : null}
            <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] px-2 sm:px-2.5 min-h-[36px] sm:min-h-[38px] flex items-center min-w-0">
              <h1 className="font-pixel-display text-[11px] sm:text-sm tracking-wider text-[#1d1b18] truncate">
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
              className="bg-[#fff6d0] hover:bg-[#f4e4a3] border-2 border-[#1d1b18] px-1.5 sm:px-2 min-h-[36px] sm:min-h-[38px] flex items-center gap-1 font-pixel-display text-[8px] sm:text-[9px] text-[#1d1b18] cursor-pointer whitespace-nowrap shrink-0 tabular-nums shadow-[2px_2px_0_#1d1b18] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
            >
              <PixelFlameIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{dailyStreak.count}D</span>
            </button>

            {onOpenSettings ? (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Open settings"
                title="Settings"
                className="pixel-btn-surface min-h-[36px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center border-2 border-[#1d1b18] text-[#1d1b18] cursor-pointer"
              >
                <PixelGearIcon className="w-4 h-4" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setResetViewNonce((n) => n + 1)}
              aria-label="Reset 3D camera view"
              title="Reset View"
              className="pixel-btn-surface min-h-[36px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center border-2 border-[#1d1b18] text-[#1d1b18] cursor-pointer"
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
                    className={`min-h-[36px] sm:min-h-[38px] px-1.5 sm:px-2.5 flex items-center border-2 border-[#1d1b18] font-pixel-display text-[8px] sm:text-[9px] cursor-pointer shrink-0 whitespace-nowrap ${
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
                    className="pixel-btn-surface min-h-[36px] min-w-[36px] sm:min-h-[38px] px-2 sm:px-2.5 flex items-center justify-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[8px] sm:text-[9px] text-[#1d1b18] cursor-pointer shrink-0"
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
          <div className="absolute top-[calc(max(10px,env(safe-area-inset-top))+46px)] right-3 z-20 flex flex-col items-end gap-1.5">
            {canGoHere ? (
              <button
                type="button"
                disabled={movingHere}
                onClick={handleGoHere}
                className="pixel-btn-primary min-h-[36px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer disabled:opacity-60 shadow-[2px_2px_0_#1d1b18]"
              >
                {movingHere ? 'MOVING...' : 'GO HERE'}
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
                className="pixel-btn-surface min-h-[36px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer shadow-[2px_2px_0_#1d1b18] flex items-center gap-1.5 whitespace-nowrap"
              >
                <PixelBackIcon className="w-3.5 h-3.5" />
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
              className="pixel-btn-surface min-h-[28px] px-2 font-pixel-display text-[7px] text-[#1d1b18] cursor-pointer"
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
          <div className="absolute bottom-3 left-3 z-20 flex flex-col items-start gap-2">
            {overdueCallTarget && !callNudgeHidden ? (
              <div className="flex items-center bg-[#b93524] border-2 border-[#1d1b18] shadow-[3px_3px_0_#1d1b18]">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMenuMemberId(null);
                    setPhoneInitialMemberId(overdueCallTarget.member.id);
                    setPhoneModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-2 font-pixel-display text-[8px] text-[#f6f2e8] uppercase cursor-pointer whitespace-nowrap"
                >
                  <PixelPhoneIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {overdueCallTarget.days === null
                      ? `Call ${overdueCallTarget.member.name}`
                      : `${overdueCallTarget.days}d since ${overdueCallTarget.member.name}`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setCallNudgeHidden(true)}
                  aria-label="Dismiss call reminder"
                  className="border-l-2 border-[#1d1b18] px-2 py-2 font-pixel-display text-[8px] text-[#f6f2e8] cursor-pointer hover:bg-[#9c2b1c]"
                >
                  X
                </button>
              </div>
            ) : null}

            {showAmmaHint && onOpenAmmaHint && !ammaHintHidden ? (
              <div className="flex items-center bg-[#f4b41b] border-2 border-[#1d1b18] shadow-[3px_3px_0_#1d1b18]">
                <button
                  type="button"
                  onClick={onOpenAmmaHint}
                  className="flex items-center gap-1.5 px-2.5 py-2 font-pixel-display text-[8px] text-[#1d1b18] uppercase cursor-pointer whitespace-nowrap"
                >
                  <PixelChatNavIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Send Amma a message</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAmmaHintHidden(true)}
                  aria-label="Dismiss hint"
                  className="border-l-2 border-[#1d1b18] px-2 py-2 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer hover:bg-[#e5a610]"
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
          initialMemberId={phoneInitialMemberId}
          recentMessagesByMember={recentMessagesByMember}
          recentMemoriesByMember={recentMemoriesByMember}
          onMarkCalled={onMarkCalled}
          onAddNumber={(member) => {
            if (!isDemo && onSaveMember) {
              setPhoneEditMember(member);
            }
          }}
          onClose={() => {
            setPhoneModalOpen(false);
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
