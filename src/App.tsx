import { Component, ErrorInfo, lazy, ReactNode, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuthActions, useAuthToken } from '@convex-dev/auth/react';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { api } from '../convex/_generated/api';
import { Id } from '../convex/_generated/dataModel';
import { AuthScreen } from './components/auth/AuthScreen';
import { ClaimMemberScreen } from './components/auth/ClaimMemberScreen';
import { HouseGateScreen } from './components/auth/HouseGateScreen';
import { LanguageSelectScreen } from './components/auth/LanguageSelectScreen';
import { ChatScreen, ChatSyncAdapter } from './components/chat/ChatScreen';
import { FamilyListScreen } from './components/family/FamilyListScreen';
import { FamilyMemberModal } from './components/family/FamilyMemberModal';
import { PixelBottomNavbar } from './components/layout/PixelBottomNavbar';
import { PixelHeader } from './components/layout/PixelHeader';
import {
  CreatedOnboardingMember,
  OnboardingScreen,
} from './components/onboarding/OnboardingScreen';
import { AskAanganModal, ScheduledReminderItem } from './components/ask/AskAanganModal';
import { RoomPhoneModal, VoiceNoteItem } from './components/sandbox/RoomPhoneModal';
import type { RoomTourTargets } from './components/sandbox/SandboxRoomCanvas';
import {
  type RadioClipItem,
  type RoomSwitcherItem,
  SandboxGameScreen,
} from './components/sandbox/SandboxGameScreen';
import type { TvSlideEntry } from './components/sandbox/voxel/voxelTvScreen';
import { SpeechBubbleItem } from './components/sandbox/RoomSpeechBubbles';

const ItemCaptureScreen = lazy(() =>
  import('./components/item-builder/ItemCaptureScreen').then((m) => ({
    default: m.ItemCaptureScreen,
  })),
);
import { HouseAccountInfo, SettingsModal } from './components/stubs/SettingsModal';
import { SpotlightTour } from './components/tour/SpotlightTour';
import { I18nKey, useI18n } from './i18n/I18nContext';
import {
  setSarvamAuthTokenGetter,
  TalkOpenScreenTarget,
  translateAndSpeakMessage,
} from './services/sarvamService';
import { getSavedPets } from './services/storage';
import {
  deletePlacedItem,
  getPlacedItems,
  savePlacedItem,
  updatePlacedItemStory,
} from './services/roomItemsStorage';
import {
  deleteFamilyMember,
  getFamilyMembers,
  hasCompletedOnboarding,
  markOnboardingCompleted,
  replaceAllFamilyMembers,
  saveFamilyMember,
  seedSampleFamilyMembers,
  suggestTraitsForMember,
} from './services/familyMembersStorage';
import {
  deleteHumanAvatar,
  getAllHumanAvatars,
  saveHumanAvatar,
} from './services/humanAvatarsStorage';
import {
  deleteLocalHousePet,
  getLocalHousePets,
  upsertLocalHousePet,
} from './services/housePetsStorage';
import {
  deleteLocalMemberLocation,
  getLocalDemoClaimedMemberId,
  getLocalMemberLocationsMap,
  resolveMemberLocations,
  saveLocalMemberLocation,
  setLocalDemoClaimedMemberId,
  StoredLocationsMap,
} from './services/memberLocationsStorage';
import {
  getScopedName,
  getStoredDemoModeFlag,
  setActiveStorageScope,
  setStoredDemoModeFlag,
} from './services/storageScope';
import {
  getDemoSeededLastCalledAt,
  loadLocalLastCalledMap,
  saveLocalLastCalledTimestamp,
} from './utils/callCadence';
import {
  buildDemoBuiltInMemories,
  isBuiltInDemoMemoryId,
} from './utils/demoMemories';
import demoSampleVoices from './utils/demoSampleVoices.json';
import {
  loadDemoVoiceEnabled,
  saveDemoVoiceEnabled,
} from './utils/demoVoicePreference';
import {
  loadHeardVoiceNoteIds,
  markVoiceNoteHeard,
} from './utils/roomAudioController';
import {
  CharacterPose,
  DEFAULT_CHARACTER_SPOT,
  FamilyMember,
  HumanAppearanceTraits,
  LIVING_ROOM_ID,
  MemberLocation,
  RoomCharacter,
  SAMPLE_FAMILY_MEMBERS,
  SarvamLanguageCode,
} from './types/family';
import {
  ChatMessage,
  ChatThreadId,
  FAMILY_GROUP_ID,
  getGiftOption,
  GiftType,
} from './types/chat';
import {
  FrameSlotId,
  ItemVoiceStory,
  PendingItemPlacement,
  PlacedRoomItem,
} from './types/itemCapture';
import { BottomNavTab } from './types/navigation';
import { HousePet, SavedPet } from './types/pet';

const NAV_TITLE_KEYS: Record<BottomNavTab, I18nKey> = {
  home: 'nav.home',
  chat: 'nav.chat',
  build: 'nav.build',
  family: 'nav.family',
};

interface DemoSpotPreset {
  x: number;
  z: number;
  pose: CharacterPose;
  fixedYaw?: number;
}

const DEMO_LIVING_ROOM_SPOTS: Record<string, DemoSpotPreset> = {
  dadi: { x: -2.3, z: -1.86, pose: 'sit_chair', fixedYaw: 1.48 },
  diya: { x: -1.73, z: 1.59, pose: 'sit_chair', fixedYaw: 2.34 },
  amma: { x: 0.96, z: -0.92, pose: 'stand' },
};

const DEMO_LIVING_ROOM_FALLBACK_SPOTS: readonly DemoSpotPreset[] = [
  { x: -0.82, z: 0.62, pose: 'sit_floor', fixedYaw: 0.92 },
  { x: 1.46, z: 0.14, pose: 'stand' },
  { x: -2.3, z: -1.46, pose: 'sit_chair', fixedYaw: 1.48 },
];

const DEMO_LAPTOP_ROOM_MEMBERS = new Set(['appa', 'aarav']);

const DEMO_STUDY_DESK_SPOT: DemoSpotPreset = {
  x: -1.94,
  z: 1.56,
  pose: 'work_laptop',
  fixedYaw: 1.48,
};

interface DemoSampleLineEntry {
  file: string;
  text: string;
}

const DEMO_SAMPLE_VOICE_ENTRIES = demoSampleVoices as Record<
  string,
  { speaker: string; languageCode: string; lines: DemoSampleLineEntry[] }
>;

const DEFAULT_DEMO_SAMPLE_LINES: readonly { text: string; file: string | null }[] = [
  { text: 'Lovely day at home!', file: null },
  { text: 'Glad we are all together!', file: null },
];

const DEMO_SAMPLE_BUBBLE_PREFIX = 'demo-sample-';

interface MemberSyncAdapter {
  members: FamilyMember[];
  avatars: Record<string, HumanAppearanceTraits>;
  claimedMemberId: string | null;
  myRole: 'owner' | 'member';
  locations: MemberLocation[];
  saveMember: (member: FamilyMember, isNew: boolean) => Promise<FamilyMember>;
  deleteMember: (memberId: string) => Promise<void>;
  saveAvatar: (memberId: string, traits: HumanAppearanceTraits) => Promise<void>;
  deleteAvatar: (memberId: string) => Promise<void>;
  moveMyCharacter: (roomId: string, x: number, z: number) => Promise<MemberLocation>;
  markMemberCalled: (memberId: string) => Promise<number>;
}

interface PetSyncAdapter {
  pets: HousePet[];
  savePet: (pet: HousePet, isNew: boolean) => Promise<HousePet>;
  deletePet: (petId: string) => Promise<void>;
}

interface MemorySyncAdapter {
  memories: PlacedRoomItem[];
  saveMemory: (input: {
    kind: 'frame' | 'shelf';
    roomId: string;
    slotId: string;
    title: string;
    dataUrl: string;
  }) => Promise<string>;
  setVoiceNote: (input: {
    memoryId: string;
    audioBlob: Blob;
    transcript: string;
    languageCode: string;
  }) => Promise<void>;
  deleteMemory: (memoryId: string) => Promise<void>;
}

interface HouseWorkspaceProps {
  mode: 'demo' | 'account';
  hasConvex: boolean;
  houseScope?: string;
  houseInfo?: HouseAccountInfo | null;
  accountTourCompleted?: boolean;
  onCompleteAccountTour?: () => Promise<void> | void;
  syncedMemberAdapter?: MemberSyncAdapter;
  syncedChatAdapter?: ChatSyncAdapter;
  syncedPetAdapter?: PetSyncAdapter;
  syncedMemoryAdapter?: MemorySyncAdapter;
  reminders?: ScheduledReminderItem[];
  onSendGift?: (input: { memberId: string; giftType: GiftType; note?: string }) => Promise<void>;
  onScheduleReminder?: (input: {
    threadId: ChatThreadId;
    recipientLabel: string;
    text: string;
    targetLanguageCode: SarvamLanguageCode;
    speaker: 'priya' | 'shubh';
    remindAt: number;
  }) => Promise<void>;
  onCancelReminder?: (reminderId: string) => Promise<void>;
  onSignOut?: () => Promise<void> | void;
  onExitDemo?: () => void;
}

function HouseWorkspace({
  mode,
  hasConvex,
  houseScope,
  houseInfo,
  accountTourCompleted,
  onCompleteAccountTour,
  syncedMemberAdapter,
  syncedChatAdapter,
  syncedPetAdapter,
  syncedMemoryAdapter,
  reminders,
  onSendGift,
  onScheduleReminder,
  onCancelReminder,
  onSignOut,
  onExitDemo,
}: HouseWorkspaceProps) {
  const { t, language, syncFromMemberLanguage } = useI18n();
  const isSyncedAccount = Boolean(syncedMemberAdapter);
  const [onboardingDone, setOnboardingDone] = useState<boolean>(() =>
    isSyncedAccount ? true : hasCompletedOnboarding(),
  );
  const [membersHydrated, setMembersHydrated] = useState<boolean>(() => isSyncedAccount);
  const [activeNavTab, setActiveNavTab] = useState<BottomNavTab>('home');
  const [selectedMember, setSelectedMember] = useState<FamilyMember | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string>(LIVING_ROOM_ID);
  const [chatMemberId, setChatMemberId] = useState<string | null>(null);
  const [savedPets, setSavedPets] = useState<SavedPet[]>([]);
  const [localFamilyMembers, setLocalFamilyMembers] = useState<FamilyMember[]>(() =>
    hasCompletedOnboarding() ? [] : SAMPLE_FAMILY_MEMBERS,
  );
  const [localHousePets, setLocalHousePets] = useState<HousePet[]>(() =>
    syncedPetAdapter ? [] : getLocalHousePets(),
  );
  const [localLocationsMap, setLocalLocationsMap] = useState<StoredLocationsMap>(() =>
    syncedMemberAdapter ? {} : getLocalMemberLocationsMap(),
  );
  const [placedItems, setPlacedItems] = useState<PlacedRoomItem[]>([]);
  const [localHumanAvatars, setLocalHumanAvatars] = useState<Record<string, HumanAppearanceTraits>>({});
  const [pendingPlacement, setPendingPlacement] = useState<PendingItemPlacement | null>(null);
  const [placementError, setPlacementError] = useState<string | null>(null);
  const [selectedRoomItemId, setSelectedRoomItemId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [askAanganOpen, setAskAanganOpen] = useState(false);
  const [talkPhoneModalOpen, setTalkPhoneModalOpen] = useState(false);
  const [talkPhoneEditMember, setTalkPhoneEditMember] = useState<FamilyMember | null>(null);
  const [demoChatVersion, setDemoChatVersion] = useState(0);
  const [localLastCalledMap, setLocalLastCalledMap] = useState<Record<string, number>>(() =>
    loadLocalLastCalledMap(),
  );
  const [dismissedDemoMemoryIds, setDismissedDemoMemoryIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [speechBubbles, setSpeechBubbles] = useState<SpeechBubbleItem[]>([]);
  const [bubbleVoiceEnabled, setBubbleVoiceEnabled] = useState<boolean>(() =>
    loadDemoVoiceEnabled(),
  );
  const [heardVoiceNoteIds, setHeardVoiceNoteIds] = useState<Set<string>>(() =>
    loadHeardVoiceNoteIds(),
  );
  const [chatAutoRecordNonce, setChatAutoRecordNonce] = useState(0);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourTargetsNeeded, setTourTargetsNeeded] = useState(false);
  const [tourTargets, setTourTargets] = useState<RoomTourTargets>({
    character: null,
    pet: null,
    telephone: null,
  });
  const appShellRef = useRef<HTMLDivElement | null>(null);
  const autoTourCheckedRef = useRef(false);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const messagesSeededRef = useRef(false);

  const isHouseOwner = syncedMemberAdapter ? syncedMemberAdapter.myRole === 'owner' : true;
  const isDemoHouse = mode === 'demo' || Boolean(houseInfo?.isDemo);
  const voiceEnabled = mode === 'account';

  const rawFamilyMembers = syncedMemberAdapter ? syncedMemberAdapter.members : localFamilyMembers;
  const familyMembers = useMemo<FamilyMember[]>(
    () =>
      rawFamilyMembers.map((member) => {
        const localTs = localLastCalledMap[member.id];
        const serverTs = member.lastCalledAt;
        const seededDemoTs =
          isDemoHouse && serverTs === undefined && localTs === undefined
            ? getDemoSeededLastCalledAt(member.id)
            : undefined;
        const bestTs =
          serverTs !== undefined && localTs !== undefined
            ? Math.max(serverTs, localTs)
            : (serverTs ?? localTs ?? seededDemoTs);
        return bestTs !== undefined ? { ...member, lastCalledAt: bestTs } : member;
      }),
    [rawFamilyMembers, localLastCalledMap, isDemoHouse],
  );
  const humanAvatars = syncedMemberAdapter ? syncedMemberAdapter.avatars : localHumanAvatars;
  const housePets = syncedPetAdapter ? syncedPetAdapter.pets : localHousePets;
  const combinedRoomItems = useMemo<PlacedRoomItem[]>(() => {
    const baseItems = syncedMemoryAdapter
      ? [
          ...syncedMemoryAdapter.memories,
          ...placedItems.filter((item) => item.spot !== 'wall' && item.spot !== 'shelf'),
        ]
      : placedItems;
    if (!isDemoHouse) {
      return baseItems;
    }
    const memberIdSet = new Set(familyMembers.map((member) => member.id));
    const demoBuiltIns = buildDemoBuiltInMemories().filter((demoItem) => {
      if (dismissedDemoMemoryIds.has(demoItem.id)) return false;
      if (demoItem.roomId !== LIVING_ROOM_ID && !memberIdSet.has(demoItem.roomId)) {
        return false;
      }
      const slotTaken = baseItems.some((item) => {
        if (item.roomId !== demoItem.roomId || item.spot !== demoItem.spot) return false;
        if (demoItem.slotId && item.slotId) {
          return item.slotId === demoItem.slotId;
        }
        return (
          Math.hypot(item.x - demoItem.x, item.z - demoItem.z) < 0.08 &&
          Math.abs(item.y - demoItem.y) < 0.08
        );
      });
      return !slotTaken;
    });
    return [...baseItems, ...demoBuiltIns];
  }, [syncedMemoryAdapter, placedItems, isDemoHouse, familyMembers, dismissedDemoMemoryIds]);
  const tourSessionKey = isDemoHouse
    ? houseScope
      ? `aangan_demo_tour_done_${houseScope}`
      : 'aangan_demo_tour_done_local'
    : null;
  const hasOwnMessage = Boolean(
    syncedChatAdapter?.messages.some((message) => message.isOwnMessage),
  );
  const hasAmmaMember = familyMembers.some((member) => member.id === 'amma');

  const activeClaimedMemberId = syncedMemberAdapter
    ? syncedMemberAdapter.claimedMemberId
    : getLocalDemoClaimedMemberId(familyMembers);

  const claimedMemberLang = activeClaimedMemberId
    ? familyMembers.find((member) => member.id === activeClaimedMemberId)?.defaultLanguageCode
    : undefined;

  useEffect(() => {
    syncFromMemberLanguage(claimedMemberLang);
  }, [claimedMemberLang, syncFromMemberLanguage]);

  const userDesiredLanguage: SarvamLanguageCode =
    language !== 'en-IN' ? language : (claimedMemberLang ?? 'en-IN');

  useEffect(() => {
    const el = appShellRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (!el) return;
    el.inert = tourOpen;
    return () => {
      el.inert = false;
    };
  }, [tourOpen]);

  useEffect(() => {
    if (autoTourCheckedRef.current) return;
    if (!membersHydrated) return;
    if (!isSyncedAccount && !onboardingDone) return;
    if (settingsOpen || askAanganOpen || talkPhoneModalOpen || talkPhoneEditMember) return;

    autoTourCheckedRef.current = true;

    if (isDemoHouse) {
      let done = false;
      try {
        done = Boolean(tourSessionKey && window.sessionStorage.getItem(tourSessionKey) === '1');
      } catch {
        done = false;
      }
      if (!done) {
        setActiveNavTab('home');
        setActiveRoomId(LIVING_ROOM_ID);
        setSelectedMember(null);
        setChatMemberId(null);
        setTourOpen(true);
      }
      return;
    }

    if (accountTourCompleted === false) {
      setActiveNavTab('home');
      setActiveRoomId(LIVING_ROOM_ID);
      setSelectedMember(null);
      setChatMemberId(null);
      setTourOpen(true);
    }
  }, [
    membersHydrated,
    isSyncedAccount,
    onboardingDone,
    settingsOpen,
    askAanganOpen,
    talkPhoneModalOpen,
    talkPhoneEditMember,
    isDemoHouse,
    tourSessionKey,
    accountTourCompleted,
  ]);

  const handleFinishTour = useCallback(() => {
    setTourOpen(false);
    setTourTargetsNeeded(false);
    setTourTargets({ character: null, pet: null, telephone: null });
    if (isDemoHouse && tourSessionKey) {
      try {
        window.sessionStorage.setItem(tourSessionKey, '1');
      } catch {
        // Ignore sessionStorage errors
      }
    } else if (!isDemoHouse && !accountTourCompleted) {
      void Promise.resolve(onCompleteAccountTour?.()).catch((err) => {
        console.warn('[tour] completeTour failed:', err instanceof Error ? err.message : err);
      });
    }
  }, [isDemoHouse, tourSessionKey, accountTourCompleted, onCompleteAccountTour]);

  const handleReplayTour = useCallback(() => {
    setActiveNavTab('home');
    setActiveRoomId(LIVING_ROOM_ID);
    setSelectedMember(null);
    setChatMemberId(null);
    setPendingPlacement(null);
    setAskAanganOpen(false);
    setTalkPhoneModalOpen(false);
    setTalkPhoneEditMember(null);
    setTourTargetsNeeded(false);
    setTourOpen(true);
  }, []);

  const memberLocations: MemberLocation[] = useMemo(
    () =>
      syncedMemberAdapter
        ? syncedMemberAdapter.locations
        : resolveMemberLocations(familyMembers, localLocationsMap),
    [syncedMemberAdapter, familyMembers, localLocationsMap],
  );

  const myCharacterLocation: MemberLocation | null = useMemo(() => {
    if (!activeClaimedMemberId) return null;
    return (
      memberLocations.find((loc) => loc.memberId === activeClaimedMemberId) ?? {
        memberId: activeClaimedMemberId,
        roomId: activeClaimedMemberId,
        x: DEFAULT_CHARACTER_SPOT.x,
        z: DEFAULT_CHARACTER_SPOT.z,
      }
    );
  }, [activeClaimedMemberId, memberLocations]);

  useEffect(() => {
    let mounted = true;
    getSavedPets()
      .then((pets) => {
        if (mounted) {
          setSavedPets(pets);
        }
      })
      .catch(() => {
        // IndexedDB unavailable; stay on default state
      });

    getPlacedItems()
      .then((items) => {
        if (mounted) {
          setPlacedItems(items);
        }
      })
      .catch(() => {
        // IndexedDB unavailable; keep items in memory only
      });

    if (!isSyncedAccount) {
      getFamilyMembers()
        .then((members) => {
          if (mounted) {
            setLocalFamilyMembers(members);
            setMembersHydrated(true);
          }
        })
        .catch(() => {
          if (mounted) {
            setMembersHydrated(true);
          }
        });

      getAllHumanAvatars()
        .then((avatars) => {
          if (mounted) {
            setLocalHumanAvatars(avatars);
          }
        })
        .catch(() => {
          // IndexedDB unavailable; keep avatars in memory only
        });
    }

    if (!syncedPetAdapter) {
      setLocalHousePets(getLocalHousePets());
    }
    if (!isSyncedAccount) {
      setLocalLocationsMap(getLocalMemberLocationsMap());
    }

    return () => {
      mounted = false;
    };
  }, [isSyncedAccount, syncedPetAdapter]);

  const activePet = savedPets.length > 0 ? savedPets[0] : null;

  const handleSelectNavTab = (tab: BottomNavTab) => {
    setActiveNavTab(tab);
    setSelectedMember(null);
    setChatMemberId(null);
    setSelectedRoomItemId(null);
    setPlacementError(null);
    if (tab === 'home') {
      setActiveRoomId(LIVING_ROOM_ID);
    }
  };

  const roomSwitcherItems: RoomSwitcherItem[] = [
    { id: LIVING_ROOM_ID, label: 'LIVING ROOM' },
    ...familyMembers.map((member) => ({
      id: member.id,
      label: member.name.toUpperCase(),
    })),
  ];

  const navigateToRoom = (roomId: string, itemId?: string) => {
    setChatMemberId(null);
    setPlacementError(null);
    setActiveRoomId(roomId);
    setSelectedRoomItemId(itemId ?? null);
    if (roomId === LIVING_ROOM_ID) {
      setActiveNavTab('home');
      setSelectedMember(null);
    } else {
      const nextMember = familyMembers.find((member) => member.id === roomId) ?? null;
      setActiveNavTab('family');
      setSelectedMember(nextMember);
    }
  };

  const makeItemId = () =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `item_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

  const handleSaveFrameMemory = async (input: {
    roomId: string;
    slotId: FrameSlotId;
    title: string;
    photoDataUrl: string;
  }) => {
    if (syncedMemoryAdapter) {
      const savedId = await syncedMemoryAdapter.saveMemory({
        kind: 'frame',
        roomId: input.roomId,
        slotId: input.slotId,
        title: input.title,
        dataUrl: input.photoDataUrl,
      });
      navigateToRoom(input.roomId, savedId);
      return;
    }

    const coords =
      input.slotId === 'frame_left'
        ? { x: -2.36, y: 2.52, z: -3.1 }
        : { x: -1.62, y: 2.52, z: -3.1 };
    const existing = placedItems.find(
      (item) =>
        item.roomId === input.roomId &&
        item.spot === 'wall' &&
        item.slotId === input.slotId,
    );
    const newItem: PlacedRoomItem = {
      id: makeItemId(),
      roomId: input.roomId,
      name: input.title,
      spot: 'wall',
      slotId: input.slotId,
      pngDataUrl: input.photoDataUrl,
      x: coords.x,
      y: coords.y,
      z: coords.z,
      createdAtIso: new Date().toISOString(),
    };
    setPlacedItems((prev) => [
      newItem,
      ...prev.filter((item) => item.id !== existing?.id),
    ]);
    if (existing) {
      void deletePlacedItem(existing.id).catch(() => {});
    }
    void savePlacedItem(newItem).catch((err) => {
      console.warn('[room-items] save failed:', err instanceof Error ? err.message : err);
    });
    setPendingPlacement(null);
    navigateToRoom(input.roomId, newItem.id);
  };

  const handlePlaceItemFromBuild = (placement: PendingItemPlacement) => {
    if (placement.spot !== 'shelf' || placement.roomId === LIVING_ROOM_ID) {
      return;
    }
    setPlacementError(null);
    setPendingPlacement(placement);
    navigateToRoom(placement.roomId);
  };

  const handlePlaceOnFloor = (x: number, y: number, z: number, slotId?: string) => {
    if (!pendingPlacement) return;
    if (pendingPlacement.spot === 'shelf' && syncedMemoryAdapter) {
      if (!slotId) return;
      const targetPlacement = pendingPlacement;
      setPlacementError(null);
      setPendingPlacement(null);
      void syncedMemoryAdapter
        .saveMemory({
          kind: 'shelf',
          roomId: targetPlacement.roomId,
          slotId,
          title: targetPlacement.name,
          dataUrl: targetPlacement.pngDataUrl,
        })
        .catch((err) => {
          setPlacementError(
            err instanceof Error ? err.message : 'Could not save shelf memory.',
          );
        });
      return;
    }

    const newItem: PlacedRoomItem = {
      id: makeItemId(),
      roomId: pendingPlacement.roomId,
      name: pendingPlacement.name,
      spot: pendingPlacement.spot,
      ...(slotId ? { slotId } : {}),
      pngDataUrl: pendingPlacement.pngDataUrl,
      ...(pendingPlacement.modelParts && pendingPlacement.modelParts.length > 0
        ? { modelParts: pendingPlacement.modelParts }
        : {}),
      x,
      y,
      z,
      createdAtIso: new Date().toISOString(),
    };
    setPlacedItems((prev) => [newItem, ...prev]);
    void savePlacedItem(newItem).catch((err) => {
      console.warn('[room-items] save failed:', err instanceof Error ? err.message : err);
    });
    setPendingPlacement(null);
  };

  const handleDeletePlacedItem = (id: string) => {
    if (isBuiltInDemoMemoryId(id)) {
      setDismissedDemoMemoryIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        return next;
      });
      if (selectedRoomItemId === id) {
        setSelectedRoomItemId(null);
      }
      return;
    }
    if (syncedMemoryAdapter?.memories.some((item) => item.id === id)) {
      void syncedMemoryAdapter.deleteMemory(id).catch((err) => {
        console.warn('[memories] delete failed:', err instanceof Error ? err.message : err);
      });
      return;
    }
    setPlacedItems((prev) => prev.filter((item) => item.id !== id));
    void deletePlacedItem(id).catch((err) => {
      console.warn('[room-items] delete failed:', err instanceof Error ? err.message : err);
    });
  };

  const handleSaveItemStory = async (
    id: string,
    story: ItemVoiceStory,
    audioBlob?: Blob,
  ) => {
    if (isBuiltInDemoMemoryId(id)) {
      throw new Error('Add your own memory photo to record a voice story.');
    }
    if (syncedMemoryAdapter?.memories.some((item) => item.id === id)) {
      if (!audioBlob) {
        throw new Error('Voice clip was not captured.');
      }
      await syncedMemoryAdapter.setVoiceNote({
        memoryId: id,
        audioBlob,
        transcript: story.transcript,
        languageCode: story.languageCode,
      });
      return;
    }
    setPlacedItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, story } : item)),
    );
    await updatePlacedItemStory(id, story);
  };

  const handleSaveMemberAvatar = async (memberId: string, traits: HumanAppearanceTraits) => {
    if (syncedMemberAdapter) {
      await syncedMemberAdapter.saveAvatar(memberId, traits);
      return;
    }
    setLocalHumanAvatars((prev) => ({ ...prev, [memberId]: traits }));
    try {
      await saveHumanAvatar(memberId, traits);
    } catch (err) {
      console.warn('[avatars] save failed:', err instanceof Error ? err.message : err);
    }
  };

  const handleDeleteMemberAvatar = async (memberId: string) => {
    if (syncedMemberAdapter) {
      await syncedMemberAdapter.deleteAvatar(memberId);
      return;
    }
    setLocalHumanAvatars((prev) => {
      const next = { ...prev };
      delete next[memberId];
      return next;
    });
    try {
      await deleteHumanAvatar(memberId);
    } catch (err) {
      console.warn('[avatars] delete failed:', err instanceof Error ? err.message : err);
    }
  };

  const handleSaveFamilyMember = async (member: FamilyMember, isNew: boolean) => {
    if (syncedMemberAdapter) {
      const saved = await syncedMemberAdapter.saveMember(member, isNew);
      if (isNew) {
        setSelectedMember(saved);
        setActiveRoomId(saved.id);
        setActiveNavTab('family');
      } else if (selectedMember?.id === saved.id) {
        setSelectedMember(saved);
      }
      return;
    }

    const saved = await saveFamilyMember(member);
    setLocalFamilyMembers((prev) =>
      isNew
        ? [...prev, saved]
        : prev.map((entry) => (entry.id === saved.id ? saved : entry)),
    );
    if (isNew) {
      const starterTraits = suggestTraitsForMember(saved);
      setLocalHumanAvatars((prev) => ({ ...prev, [saved.id]: starterTraits }));
      void saveHumanAvatar(saved.id, starterTraits).catch(() => {
        // Keep starter traits in memory if IndexedDB write fails
      });
      setSelectedMember(saved);
      setActiveRoomId(saved.id);
      setActiveNavTab('family');
    } else if (selectedMember?.id === saved.id) {
      setSelectedMember(saved);
    }
  };

  const handleDeleteFamilyMember = async (memberId: string) => {
    if (syncedMemberAdapter) {
      await syncedMemberAdapter.deleteMember(memberId);
    } else {
      await deleteFamilyMember(memberId);
      setLocalFamilyMembers((prev) => prev.filter((member) => member.id !== memberId));
      setLocalHumanAvatars((prev) => {
        const next = { ...prev };
        delete next[memberId];
        return next;
      });
      void deleteHumanAvatar(memberId).catch(() => {});
      setLocalLocationsMap(deleteLocalMemberLocation(memberId));
    }

    const roomItems = placedItems.filter((item) => item.roomId === memberId);
    if (roomItems.length > 0) {
      setPlacedItems((prev) => prev.filter((item) => item.roomId !== memberId));
      for (const item of roomItems) {
        void deletePlacedItem(item.id).catch(() => {});
      }
    }

    if (selectedMember?.id === memberId) setSelectedMember(null);
    if (chatMemberId === memberId) setChatMemberId(null);
    if (activeRoomId === memberId) setActiveRoomId(LIVING_ROOM_ID);
  };

  const handleSaveHousePet = async (pet: HousePet, isNew: boolean) => {
    if (syncedPetAdapter) {
      await syncedPetAdapter.savePet(pet, isNew);
      return;
    }
    setLocalHousePets(upsertLocalHousePet(pet));
  };

  const handleDeleteHousePet = async (petId: string) => {
    if (syncedPetAdapter) {
      await syncedPetAdapter.deletePet(petId);
      return;
    }
    setLocalHousePets(deleteLocalHousePet(petId));
  };

  const handleMoveMyCharacter = async (roomId: string, x: number, z: number) => {
    if (syncedMemberAdapter) {
      await syncedMemberAdapter.moveMyCharacter(roomId, x, z);
      return;
    }
    if (!activeClaimedMemberId) return;
    setLocalLocationsMap(
      saveLocalMemberLocation(activeClaimedMemberId, roomId, x, z, familyMembers),
    );
  };

  const handleMarkMemberCalled = useCallback(
    async (member: FamilyMember) => {
      const optimisticNow = Date.now();
      setLocalLastCalledMap(saveLocalLastCalledTimestamp(member.id, optimisticNow));
      if (syncedMemberAdapter) {
        try {
          const savedAt = await syncedMemberAdapter.markMemberCalled(member.id);
          setLocalLastCalledMap(saveLocalLastCalledTimestamp(member.id, savedAt));
        } catch (err) {
          console.warn('[calls] markMemberCalled failed:', err instanceof Error ? err.message : err);
        }
      }
    },
    [syncedMemberAdapter],
  );

  const recentMessagesByMember = useMemo<Record<string, string[]>>(() => {
    const map: Record<string, string[]> = {};
    const sourceMessages = syncedChatAdapter?.messages ?? [];
    for (let i = sourceMessages.length - 1; i >= 0; i--) {
      const msg = sourceMessages[i];
      const text = (msg.originalText || msg.translatedText || '').trim();
      if (!text) continue;
      if (msg.threadId !== FAMILY_GROUP_ID) {
        const list = map[msg.threadId] ?? [];
        if (list.length < 4) {
          list.push(text.slice(0, 140));
          map[msg.threadId] = list;
        }
      } else if (msg.senderMemberId) {
        const list = map[msg.senderMemberId] ?? [];
        if (list.length < 4) {
          list.push(text.slice(0, 140));
          map[msg.senderMemberId] = list;
        }
      }
    }
    return map;
  }, [syncedChatAdapter?.messages]);

  const voiceNotes = useMemo<VoiceNoteItem[]>(() => {
    const list: VoiceNoteItem[] = [];
    const seenIds = new Set<string>();
    const sourceMessages: ChatMessage[] = syncedChatAdapter
      ? syncedChatAdapter.messages
      : (() => {
          try {
            const raw = window.localStorage.getItem(getScopedName('aangan_chat_messages_v2'));
            const parsed = raw ? (JSON.parse(raw) as ChatMessage[]) : [];
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        })();

    for (let i = sourceMessages.length - 1; i >= 0; i--) {
      const msg = sourceMessages[i];
      if (msg.giftType) continue;
      const isOwn =
        msg.isOwnMessage === true ||
        (activeClaimedMemberId !== null && msg.senderMemberId === activeClaimedMemberId);
      if (isOwn) continue;
      const resolvedMemberId =
        msg.senderMemberId ??
        (msg.threadId !== FAMILY_GROUP_ID ? msg.threadId : '');
      const senderMember = resolvedMemberId
        ? familyMembers.find((m) => m.id === resolvedMemberId)
        : undefined;
      const memberId = senderMember?.id ?? resolvedMemberId ?? 'family';
      const memberName = senderMember?.name ?? msg.senderName ?? 'Family';
      const originalText = (msg.originalText || msg.translatedText || '').trim();
      const translatedText = (msg.translatedText || msg.originalText || '').trim();
      if (!originalText && !translatedText) continue;
      if (seenIds.has(msg.id)) continue;
      seenIds.add(msg.id);
      list.push({
        id: msg.id,
        memberId,
        memberName,
        speaker: senderMember?.voiceSpeaker ?? 'priya',
        languageCode: msg.targetLanguageCode ?? senderMember?.defaultLanguageCode ?? 'en-IN',
        originalText,
        translatedText,
        createdAtIso: msg.createdAtIso,
        audioUrl: msg.audioUrl ?? null,
        audioBase64: msg.audioBase64,
      });
      if (list.length >= 8) break;
    }

    if (isDemoHouse && list.length < 8) {
      const ammaMember = familyMembers.find((m) => m.id === 'amma');
      const ammaVoice = DEMO_SAMPLE_VOICE_ENTRIES.amma;
      const starterLine = ammaVoice?.lines?.[0];
      if (starterLine) {
        const demoNoteId = 'demo-amma-voice-note-0';
        if (!seenIds.has(demoNoteId)) {
          list.push({
            id: demoNoteId,
            memberId: ammaMember?.id ?? 'amma',
            memberName: ammaMember?.name ?? 'Amma',
            speaker: ammaMember?.voiceSpeaker ?? 'priya',
            languageCode: ammaMember?.defaultLanguageCode ?? 'en-IN',
            originalText: starterLine.text,
            translatedText: starterLine.text,
            createdAtIso: '',
            audioUrl: starterLine.file ? `/assets/demo/voices/${starterLine.file}` : null,
          });
        }
      }
    }

    return list;
  }, [syncedChatAdapter, activeClaimedMemberId, familyMembers, isDemoHouse, demoChatVersion]);

  const handleMarkVoiceNoteHeard = useCallback((noteId: string) => {
    const updated = markVoiceNoteHeard(noteId);
    setHeardVoiceNoteIds(updated);
  }, []);

  const handleLeaveVoiceNote = useCallback((member: FamilyMember) => {
    setChatMemberId(member.id);
    setSelectedMember(null);
    setActiveNavTab('chat');
    setChatAutoRecordNonce((n) => n + 1);
  }, []);

  const recentMemoriesByMember = useMemo<Record<string, string[]>>(() => {
    const map: Record<string, string[]> = {};
    const sharedLivingRoomTitles = combinedRoomItems
      .filter((item) => item.roomId === LIVING_ROOM_ID)
      .map((item) => item.name.trim())
      .filter(Boolean)
      .slice(0, 2);

    for (const member of familyMembers) {
      const ownTitles = combinedRoomItems
        .filter((item) => item.roomId === member.id)
        .map((item) => item.name.trim())
        .filter(Boolean)
        .slice(0, 2);
      const merged = [...ownTitles, ...sharedLivingRoomTitles].slice(0, 4);
      if (merged.length > 0) {
        map[member.id] = merged;
      }
    }
    return map;
  }, [combinedRoomItems, familyMembers]);

  const houseMemoryPhotos = useMemo<TvSlideEntry[]>(() => {
    const withImages = combinedRoomItems.filter((item) => Boolean(item.pngDataUrl));
    // Prefer real wall frame photos first, then shelf memories, deduplicated by id
    const wallFirst = [
      ...withImages.filter((item) => item.spot === 'wall'),
      ...withImages.filter((item) => item.spot !== 'wall'),
    ];
    return wallFirst.map((item) => ({
      id: item.id,
      title: item.name,
      imageUrl: item.pngDataUrl,
    }));
  }, [combinedRoomItems]);

  const radioClips = useMemo<RadioClipItem[]>(() => {
    const clips: RadioClipItem[] = [];
    const seenSrc = new Set<string>();
    const pushClip = (clip: RadioClipItem) => {
      if (!clip.audioSrc || seenSrc.has(clip.audioSrc)) return;
      seenSrc.add(clip.audioSrc);
      clips.push(clip);
    };

    // 1. Saved family chat voice notes (skip synthetic demo starter so demo radio keeps playing melodies)
    for (const note of voiceNotes) {
      if (note.id === 'demo-amma-voice-note-0') continue;
      const audioSrc =
        note.audioUrl ||
        (note.audioBase64 ? `data:audio/wav;base64,${note.audioBase64}` : null);
      if (!audioSrc) continue;
      pushClip({
        id: `vn-${note.id}`,
        speakerName: note.memberName,
        audioSrc,
        text: note.translatedText || note.originalText,
      });
    }

    // 2. Saved memory item voice notes
    for (const item of combinedRoomItems) {
      if (!item.voiceAudioUrl) continue;
      pushClip({
        id: `mem-${item.id}`,
        speakerName: item.creatorName || item.name,
        audioSrc: item.voiceAudioUrl,
        text: item.name,
      });
    }

    return clips;
  }, [voiceNotes, combinedRoomItems]);

  const handleSendAskAanganMessage = async (input: {
    threadId: ChatThreadId;
    recipientLabel: string;
    text: string;
    targetLanguageCode: SarvamLanguageCode;
    speaker: 'priya' | 'shubh';
  }) => {
    const trimmed = input.text.trim();
    if (!trimmed) {
      throw new Error('Please enter a message to send.');
    }

    const result = await translateAndSpeakMessage({
      text: trimmed,
      targetLanguageCode: input.targetLanguageCode,
      speaker: input.speaker,
    });

    if (syncedChatAdapter) {
      await syncedChatAdapter.sendTranslatedMessage({
        threadId: input.threadId,
        recipientLabel: input.recipientLabel,
        originalText: trimmed,
        translatedText: result.translatedText,
        targetLanguageCode: result.targetLanguageCode,
        speaker: input.speaker,
        audioBase64: result.audioBase64,
      });
      return;
    }

    const nextMessage: ChatMessage = {
      id: result.requestId || `${Date.now()}`,
      threadId: input.threadId,
      recipientLabel: input.recipientLabel,
      originalText: trimmed,
      translatedText: result.translatedText,
      targetLanguageCode: result.targetLanguageCode,
      audioBase64: result.audioBase64,
      createdAtIso: new Date().toISOString(),
    };

    try {
      const storageKey = getScopedName('aangan_chat_messages_v2');
      const raw = window.localStorage.getItem(storageKey);
      const existing = raw ? (JSON.parse(raw) as ChatMessage[]) : [];
      const nextList = Array.isArray(existing)
        ? [...existing, nextMessage].slice(-50)
        : [nextMessage];
      window.localStorage.setItem(storageKey, JSON.stringify(nextList));
    } catch {
      // Ignore storage quota issues in demo mode
    }
    setDemoChatVersion((prev) => prev + 1);
  };

  const handleSendGift = async (member: FamilyMember, giftType: GiftType, note: string) => {
    const trimmedNote = note.trim().slice(0, 120);
    const giftOption = getGiftOption(giftType);
    const bubbleText = trimmedNote
      ? `${giftOption.label}: ${trimmedNote}`
      : `Got your ${giftOption.label.toLowerCase()}!`;
    const emitGiftBubble = () => {
      setSpeechBubbles((prev) => [
        ...prev.filter(
          (b) =>
            !b.id.startsWith(DEMO_SAMPLE_BUBBLE_PREFIX) && b.senderKey !== member.id,
        ),
        {
          id: `gift-bubble-${member.id}-${Date.now()}`,
          senderKey: member.id,
          senderMemberId: member.id,
          senderName: member.name,
          text: bubbleText,
          audioUrl: null,
          createdAtMs: Date.now(),
        },
      ]);
    };

    if (onSendGift) {
      await onSendGift({
        memberId: member.id,
        giftType,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      });
      emitGiftBubble();
      return;
    }

    const messageText = trimmedNote || giftOption.sentLabel;
    const nextMessage: ChatMessage = {
      id: `gift-${Date.now()}`,
      threadId: member.id,
      recipientLabel: member.name,
      originalText: messageText,
      translatedText: messageText,
      targetLanguageCode: member.defaultLanguageCode,
      giftType,
      createdAtIso: new Date().toISOString(),
    };
    try {
      const storageKey = getScopedName('aangan_chat_messages_v2');
      const raw = window.localStorage.getItem(storageKey);
      const existing = raw ? (JSON.parse(raw) as ChatMessage[]) : [];
      const nextList = Array.isArray(existing)
        ? [...existing, nextMessage].slice(-50)
        : [nextMessage];
      window.localStorage.setItem(storageKey, JSON.stringify(nextList));
    } catch {
      // Ignore storage quota issues in demo mode
    }
    emitGiftBubble();
    setDemoChatVersion((prev) => prev + 1);
  };

  const handleCompleteOnboarding = async (entries: CreatedOnboardingMember[]) => {
    const createdMembers = entries.map((entry) => entry.member);
    const createdIds = new Set(createdMembers.map((member) => member.id));
    const sampleMembers = isDemoHouse
      ? SAMPLE_FAMILY_MEMBERS.filter((sample) => !createdIds.has(sample.id))
      : [];
    const nextMembers = [...createdMembers, ...sampleMembers];

    let savedMembers = nextMembers;
    try {
      savedMembers = await replaceAllFamilyMembers(nextMembers);
    } catch (err) {
      console.warn('[onboarding] members save failed:', err instanceof Error ? err.message : err);
    }

    const avatarEntries: Record<string, HumanAppearanceTraits> = {};
    for (const sample of sampleMembers) {
      if (!localHumanAvatars[sample.id]) {
        avatarEntries[sample.id] = suggestTraitsForMember(sample);
      }
    }
    for (const entry of entries) {
      avatarEntries[entry.member.id] = entry.traits;
    }
    for (const [memberId, traits] of Object.entries(avatarEntries)) {
      try {
        await saveHumanAvatar(memberId, traits);
      } catch (err) {
        console.warn('[onboarding] avatar save failed:', err instanceof Error ? err.message : err);
      }
    }

    if (isDemoHouse && createdMembers.length > 0) {
      setLocalDemoClaimedMemberId(createdMembers[0].id);
    }

    markOnboardingCompleted();
    setLocalFamilyMembers(savedMembers);
    setLocalHumanAvatars((prev) => ({ ...prev, ...avatarEntries }));
    setMembersHydrated(true);
    setActiveRoomId(LIVING_ROOM_ID);
    setActiveNavTab('home');
    setSelectedMember(null);
    setChatMemberId(null);
    setOnboardingDone(true);
  };

  const handleSkipOnboarding = async () => {
    let sampleMembers = [...SAMPLE_FAMILY_MEMBERS];
    try {
      sampleMembers = await seedSampleFamilyMembers();
    } catch (err) {
      console.warn('[onboarding] sample seed failed:', err instanceof Error ? err.message : err);
    }

    const avatarEntries: Record<string, HumanAppearanceTraits> = {};
    for (const sample of sampleMembers) {
      if (!localHumanAvatars[sample.id]) {
        avatarEntries[sample.id] = suggestTraitsForMember(sample);
      }
    }
    for (const [memberId, traits] of Object.entries(avatarEntries)) {
      try {
        await saveHumanAvatar(memberId, traits);
      } catch (err) {
        console.warn('[onboarding] sample avatar save failed:', err instanceof Error ? err.message : err);
      }
    }

    markOnboardingCompleted();
    setLocalFamilyMembers(sampleMembers);
    setLocalHumanAvatars((prev) => ({ ...prev, ...avatarEntries }));
    setMembersHydrated(true);
    setActiveRoomId(LIVING_ROOM_ID);
    setActiveNavTab('home');
    setSelectedMember(null);
    setChatMemberId(null);
    setOnboardingDone(true);
  };

  const handleSelectRoom = (roomId: string) => {
    setActiveRoomId(roomId);
    setSelectedRoomItemId(null);
    setPlacementError(null);
    if (pendingPlacement && pendingPlacement.roomId !== roomId) {
      setPendingPlacement(null);
    }
    if (roomId === LIVING_ROOM_ID) {
      setActiveNavTab('home');
      setSelectedMember(null);
    } else if (activeNavTab === 'family') {
      const nextMember = familyMembers.find((member) => member.id === roomId) ?? null;
      setSelectedMember(nextMember);
    }
  };

  const resolvedSelectedMember = selectedMember
    ? familyMembers.find((member) => member.id === selectedMember.id) ?? null
    : null;

  const showHomeRoom = activeNavTab === 'home';
  const showFamilyRoom = activeNavTab === 'family' && resolvedSelectedMember !== null;
  const isViewingRoom = showHomeRoom || showFamilyRoom;
  const isViewingRoomRef = useRef(isViewingRoom);
  isViewingRoomRef.current = isViewingRoom;

  useEffect(() => {
    if (!syncedChatAdapter || syncedChatAdapter.isLoading) return;
    const messages = syncedChatAdapter.messages;

    if (!messagesSeededRef.current) {
      for (const msg of messages) {
        seenMessageIdsRef.current.add(msg.id);
      }
      messagesSeededRef.current = true;
      return;
    }

    const freshItems: SpeechBubbleItem[] = [];
    const now = Date.now();
    for (const msg of messages) {
      if (seenMessageIdsRef.current.has(msg.id)) continue;
      seenMessageIdsRef.current.add(msg.id);

      if (!isViewingRoomRef.current) continue;

      const isGiftMessage = Boolean(msg.giftType);
      const isOwn =
        !isGiftMessage &&
        (msg.isOwnMessage !== false ||
          (activeClaimedMemberId !== null && msg.senderMemberId === activeClaimedMemberId));
      if (isOwn) continue;

      const isRelevantThread =
        msg.threadId === FAMILY_GROUP_ID ||
        isGiftMessage ||
        (activeClaimedMemberId !== null && msg.threadId === activeClaimedMemberId);
      if (!isRelevantThread) continue;

      const bubbleMemberId = isGiftMessage ? msg.threadId : (msg.senderMemberId ?? null);
      const recipientMember = bubbleMemberId
        ? familyMembers.find((m) => m.id === bubbleMemberId)
        : null;
      const senderKey = bubbleMemberId ?? msg.senderName ?? 'family';
      freshItems.push({
        id: msg.id,
        senderKey,
        senderMemberId: bubbleMemberId,
        senderName: isGiftMessage
          ? (recipientMember?.name ?? msg.recipientLabel ?? msg.senderName ?? 'Family')
          : (msg.senderName || 'Family'),
        text: msg.translatedText,
        audioUrl: msg.audioUrl ?? null,
        languageCode: (msg.targetLanguageCode as SarvamLanguageCode) ?? undefined,
        speaker: recipientMember?.voiceSpeaker ?? 'priya',
        createdAtMs: now,
      });
    }

    if (freshItems.length > 0) {
      setSpeechBubbles((prev) => {
        const next = prev.filter((b) => !b.id.startsWith(DEMO_SAMPLE_BUBBLE_PREFIX));
        for (const item of freshItems) {
          const existingIndex = next.findIndex((b) => b.senderKey === item.senderKey);
          if (existingIndex >= 0) {
            next[existingIndex] = item;
          } else {
            next.push(item);
          }
        }
        return next;
      });
    }
  }, [syncedChatAdapter, activeClaimedMemberId, familyMembers]);

  const handleDismissBubble = useCallback((id: string) => {
    setSpeechBubbles((prev) => prev.filter((bubble) => bubble.id !== id));
  }, []);

  useEffect(() => {
    if (!isViewingRoom) {
      setSpeechBubbles((prev) => (prev.length > 0 ? [] : prev));
    }
  }, [isViewingRoom]);

  const activeRoomMember =
    activeRoomId === LIVING_ROOM_ID
      ? null
      : familyMembers.find((member) => member.id === activeRoomId) ?? null;

  const effectiveRoomId = activeRoomMember ? activeRoomMember.id : LIVING_ROOM_ID;

  const currentRoomCharacters: RoomCharacter[] = useMemo(() => {
    const validIds = new Set(familyMembers.map((member) => member.id));
    let fallbackIndex = 0;

    return familyMembers
      .map((member): RoomCharacter => {
        const rawLoc = memberLocations.find((loc) => loc.memberId === member.id);
        const isDefaultSpot =
          !rawLoc ||
          (rawLoc.roomId === member.id &&
            Math.abs(rawLoc.x - DEFAULT_CHARACTER_SPOT.x) < 0.002 &&
            Math.abs(rawLoc.z - DEFAULT_CHARACTER_SPOT.z) < 0.002);
        const hasExplicitLocalMove = !isSyncedAccount && Boolean(localLocationsMap[member.id]);
        const useDemoPreset = isDemoHouse && isDefaultSpot && !hasExplicitLocalMove;

        if (useDemoPreset) {
          if (DEMO_LAPTOP_ROOM_MEMBERS.has(member.id)) {
            return {
              memberId: member.id,
              name: member.name,
              traits: humanAvatars[member.id] ?? suggestTraitsForMember(member),
              location: {
                memberId: member.id,
                roomId: member.id,
                x: DEMO_STUDY_DESK_SPOT.x,
                z: DEMO_STUDY_DESK_SPOT.z,
              },
              isClaimedByMe: member.id === activeClaimedMemberId,
              pose: DEMO_STUDY_DESK_SPOT.pose,
              fixedYaw: DEMO_STUDY_DESK_SPOT.fixedYaw,
            };
          }

          const preset =
            DEMO_LIVING_ROOM_SPOTS[member.id] ??
            DEMO_LIVING_ROOM_FALLBACK_SPOTS[
              fallbackIndex++ % DEMO_LIVING_ROOM_FALLBACK_SPOTS.length
            ];
          return {
            memberId: member.id,
            name: member.name,
            traits: humanAvatars[member.id] ?? suggestTraitsForMember(member),
            location: {
              memberId: member.id,
              roomId: LIVING_ROOM_ID,
              x: preset.x,
              z: preset.z,
            },
            isClaimedByMe: member.id === activeClaimedMemberId,
            pose: preset.pose,
            fixedYaw: preset.fixedYaw,
          };
        }

        const resolvedRoomId =
          rawLoc && (rawLoc.roomId === LIVING_ROOM_ID || validIds.has(rawLoc.roomId))
            ? rawLoc.roomId
            : member.id;
        const location: MemberLocation = rawLoc
          ? { ...rawLoc, roomId: resolvedRoomId }
          : {
              memberId: member.id,
              roomId: member.id,
              x: DEFAULT_CHARACTER_SPOT.x,
              z: DEFAULT_CHARACTER_SPOT.z,
            };
        return {
          memberId: member.id,
          name: member.name,
          traits: humanAvatars[member.id] ?? suggestTraitsForMember(member),
          location,
          isClaimedByMe: member.id === activeClaimedMemberId,
        };
      })
      .filter((entry) => entry.location.roomId === effectiveRoomId);
  }, [
    familyMembers,
    memberLocations,
    isSyncedAccount,
    localLocationsMap,
    isDemoHouse,
    humanAvatars,
    activeClaimedMemberId,
    effectiveRoomId,
  ]);

  // Rotate one short sample speech bubble at a time in the demo house (zero Sarvam API calls)
  const sampleBubbleCursorRef = useRef(0);
  useEffect(() => {
    if (!isDemoHouse || !isViewingRoom || tourOpen || currentRoomCharacters.length === 0) {
      setSpeechBubbles((prev) =>
        prev.some((b) => b.id.startsWith(DEMO_SAMPLE_BUBBLE_PREFIX))
          ? prev.filter((b) => !b.id.startsWith(DEMO_SAMPLE_BUBBLE_PREFIX))
          : prev,
      );
      return;
    }

    const pushNextSampleBubble = () => {
      const charIndex = sampleBubbleCursorRef.current % currentRoomCharacters.length;
      const round = Math.floor(sampleBubbleCursorRef.current / currentRoomCharacters.length);
      sampleBubbleCursorRef.current += 1;
      const speaker = currentRoomCharacters[charIndex];
      const memberVoice = DEMO_SAMPLE_VOICE_ENTRIES[speaker.memberId];
      const pool: readonly { text: string; file: string | null }[] = memberVoice
        ? memberVoice.lines
        : DEFAULT_DEMO_SAMPLE_LINES;
      const picked = pool[round % pool.length];
      const speakerMember = familyMembers.find((m) => m.id === speaker.memberId);
      const nextBubble: SpeechBubbleItem = {
        id: `${DEMO_SAMPLE_BUBBLE_PREFIX}${speaker.memberId}-${Date.now()}`,
        senderKey: speaker.memberId,
        senderMemberId: speaker.memberId,
        senderName: speaker.name,
        text: picked.text,
        audioUrl: picked.file ? `/assets/demo/voices/${picked.file}` : null,
        languageCode: (memberVoice?.languageCode as SarvamLanguageCode) ?? 'en-IN',
        speaker:
          memberVoice?.speaker === 'shubh' || speakerMember?.voiceSpeaker === 'shubh'
            ? 'shubh'
            : 'priya',
        createdAtMs: Date.now(),
      };

      setSpeechBubbles((prev) => {
        const hasRealBubble = prev.some((b) => !b.id.startsWith(DEMO_SAMPLE_BUBBLE_PREFIX));
        if (hasRealBubble) return prev;
        return [nextBubble];
      });
    };

    const initialTimer = window.setTimeout(pushNextSampleBubble, 1600);
    const intervalId = window.setInterval(pushNextSampleBubble, 7400);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [isDemoHouse, isViewingRoom, tourOpen, effectiveRoomId, currentRoomCharacters]);

  if (!isSyncedAccount && !onboardingDone) {
    return (
      <OnboardingScreen
        existingMemberIds={
          isDemoHouse ? SAMPLE_FAMILY_MEMBERS.map((member) => member.id) : undefined
        }
        onComplete={handleCompleteOnboarding}
        onSkip={handleSkipOnboarding}
      />
    );
  }

  if (!membersHydrated) {
    return <div className="w-full h-[var(--app-vvh,100dvh)] bg-[#eae4d3]" />;
  }

  return (
    <>
      <div
        ref={appShellRef}
        className="w-full h-[var(--app-vvh,100dvh)] bg-[#eae4d3] flex flex-col overflow-hidden"
      >
        {/* Reserve exact bottom space for fixed pixel navbar so content is never covered */}
        <div className="flex-1 min-h-0 flex flex-col pb-[calc(58px+env(safe-area-inset-bottom))]">
          {showHomeRoom || showFamilyRoom ? (
            <Suspense fallback={<div className="flex-1 min-h-0 bg-[#d4deb3]" />}>
              <SandboxGameScreen
                key={effectiveRoomId}
                roomKey={effectiveRoomId}
                tourPaused={tourOpen}
                tourTargetsActive={tourOpen && tourTargetsNeeded}
                onTourTargetsChange={setTourTargets}
                externalModalOpen={
                  settingsOpen ||
                  askAanganOpen ||
                  talkPhoneModalOpen ||
                  talkPhoneEditMember !== null ||
                  tourOpen
                }
                bubbleVoiceEnabled={bubbleVoiceEnabled}
                onToggleBubbleVoice={() => {
                  setBubbleVoiceEnabled((prev) => {
                    const next = !prev;
                    saveDemoVoiceEnabled(next);
                    return next;
                  });
                }}
                isMemberRoom={activeRoomMember !== null}
              roomColorOverrides={activeRoomMember?.roomColors}
              activePet={activePet}
              petLook={activeRoomMember ? null : (housePets[0]?.look ?? null)}
              pets={activeRoomMember ? undefined : housePets}
              onSavePet={activeRoomMember ? undefined : handleSaveHousePet}
              onDeletePet={activeRoomMember ? undefined : handleDeleteHousePet}
              roomOwnerName={activeRoomMember ? activeRoomMember.name : 'LIVING ROOM'}
              switcherItems={roomSwitcherItems}
              activeRoomId={effectiveRoomId}
              onSelectRoom={handleSelectRoom}
              onOpenSettings={() => setSettingsOpen(true)}
              voiceEnabled={voiceEnabled}
              onOpenMemberChat={
                activeRoomMember
                  ? () => {
                      setChatMemberId(activeRoomMember.id);
                      setSelectedMember(null);
                      setActiveNavTab('chat');
                    }
                  : undefined
              }
              onBackFromPersonalRoom={showFamilyRoom ? () => setSelectedMember(null) : undefined}
              placedItems={combinedRoomItems.filter((item) => item.roomId === effectiveRoomId)}
              initialSelectedItemId={selectedRoomItemId}
              pendingItemName={
                pendingPlacement && pendingPlacement.roomId === effectiveRoomId
                  ? pendingPlacement.name
                  : null
              }
              pendingItemSpot={
                pendingPlacement && pendingPlacement.roomId === effectiveRoomId
                  ? pendingPlacement.spot
                  : null
              }
              placementError={placementError}
              onPlaceOnFloor={handlePlaceOnFloor}
              onCancelPlacement={() => {
                setPendingPlacement(null);
                setPlacementError(null);
              }}
              onDeletePlacedItem={handleDeletePlacedItem}
              onSaveItemStory={handleSaveItemStory}
              memberAvatarTraits={
                activeRoomMember ? humanAvatars[activeRoomMember.id] ?? null : null
              }
              onSaveMemberAvatar={
                activeRoomMember &&
                (isHouseOwner || activeRoomMember.id === activeClaimedMemberId)
                  ? (traits) => handleSaveMemberAvatar(activeRoomMember.id, traits)
                  : undefined
              }
              onDeleteMemberAvatar={
                activeRoomMember && isHouseOwner
                  ? () => handleDeleteMemberAvatar(activeRoomMember.id)
                  : undefined
              }
              claimedMemberId={activeClaimedMemberId}
              myCharacterLocation={myCharacterLocation}
              roomCharacters={currentRoomCharacters}
              onMoveMyCharacter={handleMoveMyCharacter}
              speechBubbles={speechBubbles}
              onDismissBubble={handleDismissBubble}
              familyMembers={familyMembers}
              isOwner={isHouseOwner}
              isDemo={isDemoHouse}
              showAmmaHint={isDemoHouse && activeRoomMember === null && !hasOwnMessage && hasAmmaMember}
              onOpenAmmaHint={() => {
                setChatMemberId('amma');
                setSelectedMember(null);
                setActiveNavTab('chat');
              }}
              onOpenChatForMember={(memberId) => {
                setChatMemberId(memberId);
                setSelectedMember(null);
                setActiveNavTab('chat');
              }}
              onSendGift={handleSendGift}
              onSaveMember={handleSaveFamilyMember}
              onDeleteMember={handleDeleteFamilyMember}
              recentMessagesByMember={recentMessagesByMember}
              recentMemoriesByMember={recentMemoriesByMember}
              voiceNotes={voiceNotes}
              heardVoiceNoteIds={heardVoiceNoteIds}
              onMarkVoiceNoteHeard={handleMarkVoiceNoteHeard}
              onLeaveVoiceNote={handleLeaveVoiceNote}
              houseMemoryPhotos={houseMemoryPhotos}
              radioClips={radioClips}
              onMarkCalled={handleMarkMemberCalled}
              preferredLanguage={userDesiredLanguage}
              />
            </Suspense>
        ) : (
          <>
            <PixelHeader
              title={t(NAV_TITLE_KEYS[activeNavTab])}
              onOpenSettings={() => setSettingsOpen(true)}
            />
            <main className="flex-1 min-h-0 flex flex-col">
              {activeNavTab === 'chat' ? (
                <ChatScreen
                  key={`chat-${demoChatVersion}`}
                  members={familyMembers}
                  initialMemberId={chatMemberId}
                  autoStartRecordNonce={chatAutoRecordNonce}
                  onConsumeAutoStartRecord={() => setChatAutoRecordNonce(0)}
                  chatSync={syncedChatAdapter}
                  isDemo={isDemoHouse}
                  onVisitMemberRoom={(member) => {
                    setActiveNavTab('family');
                    setSelectedMember(member);
                    setActiveRoomId(member.kind === 'pet' ? LIVING_ROOM_ID : member.id);
                  }}
                />
              ) : activeNavTab === 'family' ? (
                <FamilyListScreen
                  members={familyMembers}
                  isOwner={isHouseOwner}
                  claimedMemberId={activeClaimedMemberId}
                  showPhoneField={!isDemoHouse}
                  onSelectMember={(member) => {
                    setSelectedMember(member);
                    setActiveRoomId(member.kind === 'pet' ? LIVING_ROOM_ID : member.id);
                  }}
                  onSaveMember={handleSaveFamilyMember}
                  onDeleteMember={handleDeleteFamilyMember}
                  pets={housePets}
                  onSavePet={handleSaveHousePet}
                  onDeletePet={handleDeleteHousePet}
                  onOpenLivingRoom={() => navigateToRoom(LIVING_ROOM_ID)}
                />
              ) : activeNavTab === 'build' ? (
                <Suspense fallback={<div className="flex-1 min-h-0 bg-[#eae4d3]" />}>
                  <ItemCaptureScreen
                    rooms={roomSwitcherItems}
                    savedItems={combinedRoomItems}
                    isDemo={isDemoHouse}
                    onSaveFrameMemory={handleSaveFrameMemory}
                    onPlaceItem={handlePlaceItemFromBuild}
                    onOpenRoom={navigateToRoom}
                    onDeleteItem={handleDeletePlacedItem}
                  />
                </Suspense>
              ) : null}
            </main>
          </>
        )}
      </div>

      <PixelBottomNavbar
        activeTab={activeNavTab}
        onSelectTab={handleSelectNavTab}
        talkOpen={askAanganOpen}
        talkDisabled={!voiceEnabled}
        onOpenTalk={voiceEnabled ? () => setAskAanganOpen(true) : undefined}
      />

      <SettingsModal
        isOpen={settingsOpen}
        mode={mode}
        hasConvex={hasConvex}
        houseInfo={houseInfo}
        onSignOut={onSignOut}
        onExitDemo={onExitDemo}
        onReplayTour={handleReplayTour}
        onClose={() => setSettingsOpen(false)}
      />

      <RoomPhoneModal
        isOpen={talkPhoneModalOpen}
        members={familyMembers}
        isOwner={isHouseOwner}
        claimedMemberId={activeClaimedMemberId}
        isDemo={isDemoHouse}
        voiceEnabled={voiceEnabled}
        audioMuted={!bubbleVoiceEnabled}
        initialTab="directory"
        recentMessagesByMember={recentMessagesByMember}
        recentMemoriesByMember={recentMemoriesByMember}
        voiceNotes={voiceNotes}
        heardVoiceNoteIds={heardVoiceNoteIds}
        onMarkVoiceNoteHeard={handleMarkVoiceNoteHeard}
        onLeaveVoiceNote={(member) => {
          setTalkPhoneModalOpen(false);
          handleLeaveVoiceNote(member);
        }}
        onMarkCalled={handleMarkMemberCalled}
        onAddNumber={(member) => {
          if (!isDemoHouse) {
            setTalkPhoneModalOpen(false);
            setTalkPhoneEditMember(member);
          }
        }}
        onClose={() => setTalkPhoneModalOpen(false)}
      />

      {talkPhoneEditMember && !isDemoHouse ? (
        <FamilyMemberModal
          initialMember={talkPhoneEditMember}
          showPhoneField={true}
          focusPhone={true}
          onSave={handleSaveFamilyMember}
          onDelete={isHouseOwner ? handleDeleteFamilyMember : undefined}
          onClose={() => setTalkPhoneEditMember(null)}
        />
      ) : null}

      {voiceEnabled ? (
        <AskAanganModal
          isOpen={askAanganOpen}
          isDemo={isDemoHouse}
          isOwner={isHouseOwner}
          claimedMemberId={activeClaimedMemberId}
          members={familyMembers}
          petNames={housePets.map((pet) => pet.name)}
          reminders={reminders}
          onClose={() => setAskAanganOpen(false)}
          onSendMessage={handleSendAskAanganMessage}
          onScheduleReminder={onScheduleReminder}
          onCancelReminder={onCancelReminder}
          onOpenChatTab={(threadId) => {
            setSelectedMember(null);
            setChatMemberId(threadId === FAMILY_GROUP_ID ? null : threadId);
            setActiveNavTab('chat');
          }}
          onNavigateScreen={(target: { screen: TalkOpenScreenTarget; memberId?: string }) => {
            if (target.screen === 'home') {
              navigateToRoom(LIVING_ROOM_ID);
              return;
            }
            if (target.screen === 'room') {
              navigateToRoom(target.memberId || LIVING_ROOM_ID);
              return;
            }
            if (target.screen === 'chat') {
              setSelectedMember(null);
              setChatMemberId(
                !target.memberId || target.memberId === FAMILY_GROUP_ID
                  ? null
                  : target.memberId,
              );
              setActiveNavTab('chat');
              return;
            }
            if (target.screen === 'build') {
              handleSelectNavTab('build');
              return;
            }
            if (target.screen === 'family') {
              handleSelectNavTab('family');
              return;
            }
            if (target.screen === 'phone') {
              setTalkPhoneModalOpen(true);
            }
          }}
          onAddNumber={(member) => {
            if (!isDemoHouse) {
              setTalkPhoneEditMember(member);
            }
          }}
        />
      ) : null}
    </div>

      <SpotlightTour
        isOpen={tourOpen}
        tourTargets={tourTargets}
        onStepTargetsNeeded={setTourTargetsNeeded}
        onFinish={handleFinishTour}
      />
    </>
  );
}

function PixelStatusScreen({ label }: { label: string }) {
  return (
    <div className="w-full h-[var(--app-vvh,100dvh)] bg-[#eae4d3] flex items-center justify-center p-4">
      <div className="bg-[#f6f2e8] pixel-box px-6 py-5 text-center">
        <p className="font-pixel-display text-[10px] text-[#1d1b18]">{label}</p>
      </div>
    </div>
  );
}

const MAX_CHAT_AUDIO_BYTES = 5 * 1024 * 1024;
const MAX_MEMORY_IMAGE_BYTES = 2 * 1024 * 1024;

async function parseUploadStorageResponse(
  uploadRes: Response,
  fallbackError: string,
): Promise<Id<'_storage'>> {
  const rawText = await uploadRes.text();
  if (!uploadRes.ok) {
    throw new Error(fallbackError);
  }
  let parsed: { storageId?: Id<'_storage'> } | null = null;
  try {
    parsed = rawText.trim() ? (JSON.parse(rawText) as { storageId?: Id<'_storage'> }) : null;
  } catch {
    throw new Error(fallbackError);
  }
  if (!parsed?.storageId) {
    throw new Error(fallbackError);
  }
  return parsed.storageId;
}

function base64ToWavBlob(audioBase64: string): Blob {
  const binary = window.atob(audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'audio/wav' });
  if (blob.size <= 0 || blob.size > MAX_CHAT_AUDIO_BYTES) {
    throw new Error('Generated voice clip exceeds the 5 MB upload limit.');
  }
  return blob;
}

function decodeDataUrlBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (!dataUrl.startsWith('data:image/') || commaIdx < 0) {
    throw new Error('Invalid memory photo data.');
  }
  const mime = dataUrl.slice(5, commaIdx).split(';')[0]?.trim().toLowerCase() || 'image/png';
  const binary = window.atob(dataUrl.slice(commaIdx + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

async function encodeMemoryImageBlob(dataUrl: string, kind: 'frame' | 'shelf'): Promise<Blob> {
  if (kind === 'frame') {
    const encoded = await new Promise<Blob>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            if (blob && blob.size > 0) {
              resolve(blob);
            } else {
              reject(new Error('Could not encode frame photo.'));
            }
          },
          'image/jpeg',
          0.9,
        );
      };
      img.onerror = () => reject(new Error('Could not decode frame photo.'));
      img.src = dataUrl;
    });
    if (encoded.size > MAX_MEMORY_IMAGE_BYTES) {
      throw new Error('Memory photo exceeds the 2 MB upload limit.');
    }
    return encoded;
  }

  const blob = decodeDataUrlBlob(dataUrl);
  if (blob.size <= 0 || blob.size > MAX_MEMORY_IMAGE_BYTES) {
    throw new Error('Memory cutout exceeds the 2 MB upload limit.');
  }
  return blob;
}

interface AccountWorkspaceProps {
  houseScope: string;
  houseInfo: HouseAccountInfo;
  onSignOut: () => Promise<void>;
}

function AccountWorkspace({
  houseScope,
  houseInfo,
  onSignOut,
}: AccountWorkspaceProps) {
  const authToken = useAuthToken();
  const authTokenRef = useRef<string | null>(authToken);
  authTokenRef.current = authToken;

  useEffect(() => {
    setSarvamAuthTokenGetter(() => authTokenRef.current);
    return () => {
      setSarvamAuthTokenGetter(null);
    };
  }, []);

  const rawHouseState = useQuery(api.members.getHouseState, {});
  const lastHouseScopeRef = useRef(houseScope);
  const lastHouseStateRef = useRef<
    Exclude<typeof rawHouseState, undefined | null> | null
  >(null);

  if (lastHouseScopeRef.current !== houseScope) {
    lastHouseScopeRef.current = houseScope;
    lastHouseStateRef.current = null;
  }
  if (rawHouseState != null) {
    lastHouseStateRef.current = rawHouseState;
  }
  const houseState = rawHouseState ?? lastHouseStateRef.current ?? undefined;

  const rawSyncedMessages = useQuery(
    api.chat.listMessages,
    houseState?.claimedMemberId ? {} : 'skip',
  );
  const lastMessagesRef = useRef<
    Exclude<typeof rawSyncedMessages, undefined | null> | null
  >(null);
  const rawSyncedPets = useQuery(
    api.pets.listPets,
    houseState?.claimedMemberId ? {} : 'skip',
  );
  const lastPetsRef = useRef<
    Exclude<typeof rawSyncedPets, undefined | null> | null
  >(null);
  const rawSyncedReminders = useQuery(
    api.reminders.listReminders,
    houseState?.claimedMemberId ? {} : 'skip',
  );
  const lastRemindersRef = useRef<
    Exclude<typeof rawSyncedReminders, undefined | null> | null
  >(null);
  const rawSyncedMemories = useQuery(
    api.memories.listMemories,
    houseState?.claimedMemberId ? {} : 'skip',
  );
  const lastMemoriesRef = useRef<
    Exclude<typeof rawSyncedMemories, undefined | null> | null
  >(null);

  const prevScopeForCollectionsRef = useRef(houseScope);
  if (prevScopeForCollectionsRef.current !== houseScope) {
    prevScopeForCollectionsRef.current = houseScope;
    lastMessagesRef.current = null;
    lastPetsRef.current = null;
    lastRemindersRef.current = null;
    lastMemoriesRef.current = null;
  }
  if (rawSyncedMessages != null) {
    lastMessagesRef.current = rawSyncedMessages;
  }
  if (rawSyncedPets != null) {
    lastPetsRef.current = rawSyncedPets;
  }
  if (rawSyncedReminders != null) {
    lastRemindersRef.current = rawSyncedReminders;
  }
  if (rawSyncedMemories != null) {
    lastMemoriesRef.current = rawSyncedMemories;
  }
  const syncedMessages =
    rawSyncedMessages ?? lastMessagesRef.current ?? undefined;
  const syncedPets = rawSyncedPets ?? lastPetsRef.current ?? undefined;
  const syncedReminders =
    rawSyncedReminders ?? lastRemindersRef.current ?? undefined;
  const syncedMemories =
    rawSyncedMemories ?? lastMemoriesRef.current ?? undefined;

  useEffect(() => {
    return () => {
      lastHouseStateRef.current = null;
      lastMessagesRef.current = null;
      lastPetsRef.current = null;
      lastRemindersRef.current = null;
      lastMemoriesRef.current = null;
    };
  }, []);
  const completeHouseOnboarding = useMutation(api.members.completeHouseOnboarding);
  const completeTourMutation = useMutation(api.members.completeTour);
  const claimMember = useMutation(api.members.claimMember);
  const saveAndClaimMember = useMutation(api.members.saveAndClaimMember);
  const upsertMember = useMutation(api.members.upsertMember);
  const deleteMember = useMutation(api.members.deleteMember);
  const saveAvatar = useMutation(api.members.saveAvatar);
  const deleteAvatar = useMutation(api.members.deleteAvatar);
  const moveMyCharacter = useMutation(api.members.moveMyCharacter);
  const markMemberCalled = useMutation(api.members.markMemberCalled);
  const generateUploadUrl = useMutation(api.chat.generateUploadUrl);
  const sendChatMessage = useMutation(api.chat.sendMessage);
  const sendGiftMutation = useMutation(api.chat.sendGift);
  const createReminderMutation = useMutation(api.reminders.createReminder);
  const cancelReminderMutation = useMutation(api.reminders.cancelReminder);
  const saveMemoryMutation = useMutation(api.memories.saveMemory);
  const setMemoryVoiceNoteMutation = useMutation(api.memories.setMemoryVoiceNote);
  const deleteMemoryMutation = useMutation(api.memories.deleteMemory);
  const ensureDefaultPet = useMutation(api.pets.ensureDefaultPet);
  const upsertPet = useMutation(api.pets.upsertPet);
  const deletePet = useMutation(api.pets.deletePet);

  const members: FamilyMember[] = useMemo(
    () =>
      (houseState?.members ?? []).map((member) => ({
        ...member,
        defaultLanguageCode: member.defaultLanguageCode as SarvamLanguageCode,
      })),
    [houseState?.members],
  );

  const avatarsRecord: Record<string, HumanAppearanceTraits> = useMemo(() => {
    const map: Record<string, HumanAppearanceTraits> = {};
    for (const item of houseState?.avatars ?? []) {
      map[item.memberId] = item.traits;
    }
    return map;
  }, [houseState?.avatars]);

  const syncedAdapter: MemberSyncAdapter = useMemo(
    () => ({
      members,
      avatars: avatarsRecord,
      claimedMemberId: houseState?.claimedMemberId ?? null,
      myRole: houseState?.myRole ?? 'member',
      locations: houseState?.locations ?? [],
      saveMember: async (member, isNew) => {
        const saved = await upsertMember({
          member,
          starterTraits: isNew ? suggestTraitsForMember(member) : undefined,
        });
        return {
          ...saved,
          defaultLanguageCode: saved.defaultLanguageCode as SarvamLanguageCode,
        };
      },
      deleteMember: async (memberId) => {
        await deleteMember({ memberId });
      },
      saveAvatar: async (memberId, traits) => {
        await saveAvatar({ memberId, traits });
      },
      deleteAvatar: async (memberId) => {
        await deleteAvatar({ memberId });
      },
      moveMyCharacter: async (roomId, x, z) => {
        return await moveMyCharacter({ roomId, x, z });
      },
      markMemberCalled: async (memberId) => {
        return await markMemberCalled({ memberId });
      },
    }),
    [
      members,
      avatarsRecord,
      houseState?.claimedMemberId,
      houseState?.myRole,
      houseState?.locations,
      upsertMember,
      deleteMember,
      saveAvatar,
      deleteAvatar,
      moveMyCharacter,
      markMemberCalled,
    ],
  );

  const mappedMessages: ChatMessage[] = useMemo(
    () =>
      (syncedMessages ?? []).map((msg) => ({
        id: msg.id,
        threadId: msg.threadId,
        senderMemberId: msg.senderMemberId,
        senderName: msg.senderName,
        isOwnMessage: msg.isOwnMessage,
        recipientLabel: msg.recipientLabel,
        originalText: msg.originalText,
        translatedText: msg.translatedText,
        targetLanguageCode: msg.targetLanguageCode as SarvamLanguageCode,
        ...(msg.giftType ? { giftType: msg.giftType } : {}),
        ...(msg.isReminder ? { isReminder: true } : {}),
        audioUrl: msg.audioUrl,
        createdAtIso: msg.createdAtIso,
      })),
    [syncedMessages],
  );

  const mappedReminders: ScheduledReminderItem[] = useMemo(
    () =>
      (syncedReminders ?? []).map((item) => ({
        id: item.id,
        threadId: item.threadId,
        recipientLabel: item.recipientLabel,
        creatorName: item.creatorName,
        originalText: item.originalText,
        translatedText: item.translatedText,
        targetLanguageCode: item.targetLanguageCode as SarvamLanguageCode,
        remindAt: item.remindAt,
        canCancel: item.canCancel,
      })),
    [syncedReminders],
  );

  const syncedChatAdapter: ChatSyncAdapter = useMemo(
    () => ({
      messages: mappedMessages,
      isLoading: syncedMessages === undefined,
      sendTranslatedMessage: async (input) => {
        const audioBlob = base64ToWavBlob(input.audioBase64);
        const uploadUrl = await generateUploadUrl({});
        const uploadRes = await fetch(uploadUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'audio/wav' },
          body: audioBlob,
        });
        const storageId = await parseUploadStorageResponse(
          uploadRes,
          'Could not upload voice audio to Convex storage.',
        );

        await sendChatMessage({
          threadId: input.threadId,
          recipientLabel: input.recipientLabel,
          originalText: input.originalText,
          translatedText: input.translatedText,
          targetLanguageCode: input.targetLanguageCode,
          speaker: input.speaker,
          audioStorageId: storageId,
        });
      },
    }),
    [mappedMessages, syncedMessages, generateUploadUrl, sendChatMessage],
  );

  const defaultPetSeededRef = useRef(false);
  const needsDefaultPetSeed = Boolean(syncedPets?.needsDefaultSeed);

  useEffect(() => {
    if (!needsDefaultPetSeed || defaultPetSeededRef.current) return;
    defaultPetSeededRef.current = true;
    void ensureDefaultPet({}).catch(() => {
      defaultPetSeededRef.current = false;
    });
  }, [needsDefaultPetSeed, ensureDefaultPet]);

  const pets: HousePet[] = useMemo(
    () =>
      (syncedPets?.pets ?? []).map((pet) => ({
        id: pet.id,
        name: pet.name,
        species: pet.species,
        look: pet.look,
      })),
    [syncedPets?.pets],
  );

  const syncedPetAdapter: PetSyncAdapter = useMemo(
    () => ({
      pets,
      savePet: async (pet) => {
        return await upsertPet({ pet });
      },
      deletePet: async (petId) => {
        await deletePet({ petId });
      },
    }),
    [pets, upsertPet, deletePet],
  );

  const mappedMemories: PlacedRoomItem[] = useMemo(
    () =>
      (syncedMemories ?? [])
        .filter((m) => Boolean(m.imageUrl))
        .map((m) => ({
          id: m.id,
          roomId: m.roomId,
          name: m.title,
          spot: m.kind === 'frame' ? 'wall' : 'shelf',
          slotId: m.slotId,
          pngDataUrl: m.imageUrl!,
          isMemory: true,
          creatorName: m.creatorName,
          voiceAudioUrl: m.voiceAudioUrl,
          canDelete: m.canDelete,
          canEditVoice: m.canEditVoice,
          ...(m.voiceTranscript
            ? {
                story: {
                  transcript: m.voiceTranscript,
                  languageCode: m.voiceLanguageCode || 'unknown',
                  recordedAtIso: m.voiceRecordedAtIso || m.createdAtIso,
                  recordedByName: m.voiceRecordedByName,
                },
              }
            : {}),
          x: m.x,
          y: m.y,
          z: m.z,
          createdAtIso: m.createdAtIso,
        })),
    [syncedMemories],
  );

  const syncedMemoryAdapter: MemorySyncAdapter = useMemo(
    () => ({
      memories: mappedMemories,
      saveMemory: async (input) => {
        const blob = await encodeMemoryImageBlob(input.dataUrl, input.kind);
        const uploadUrl = await generateUploadUrl({});
        const uploadRes = await fetch(uploadUrl, {
          method: 'POST',
          headers: { 'Content-Type': blob.type || 'image/png' },
          body: blob,
        });
        const imageStorageId = await parseUploadStorageResponse(
          uploadRes,
          'Could not upload memory photo to storage.',
        );
        const memoryId = await saveMemoryMutation({
          kind: input.kind,
          roomId: input.roomId,
          slotId: input.slotId,
          title: input.title,
          imageStorageId,
        });
        return memoryId;
      },
      setVoiceNote: async (input) => {
        if (input.audioBlob.size <= 0 || input.audioBlob.size > MAX_CHAT_AUDIO_BYTES) {
          throw new Error('Voice clip must be 5 MB or smaller.');
        }
        const uploadUrl = await generateUploadUrl({});
        const uploadRes = await fetch(uploadUrl, {
          method: 'POST',
          headers: { 'Content-Type': input.audioBlob.type || 'audio/webm' },
          body: input.audioBlob,
        });
        const audioStorageId = await parseUploadStorageResponse(
          uploadRes,
          'Could not upload voice clip to storage.',
        );
        await setMemoryVoiceNoteMutation({
          memoryId: input.memoryId as Id<'memories'>,
          audioStorageId,
          transcript: input.transcript,
          languageCode: input.languageCode,
        });
      },
      deleteMemory: async (memoryId) => {
        await deleteMemoryMutation({ memoryId: memoryId as Id<'memories'> });
      },
    }),
    [
      mappedMemories,
      generateUploadUrl,
      saveMemoryMutation,
      setMemoryVoiceNoteMutation,
      deleteMemoryMutation,
    ],
  );

  if (houseState === undefined) {
    return <PixelStatusScreen label="LOADING HOUSE STATE..." />;
  }

  if (members.length === 0 && houseInfo.role === 'owner') {
    return (
      <OnboardingScreen
        onComplete={async (entries) => {
          await completeHouseOnboarding({
            entries: entries.map((entry) => ({
              member: entry.member,
              traits: entry.traits,
            })),
          });
        }}
        onSkip={async () => {
          await completeHouseOnboarding({
            entries: SAMPLE_FAMILY_MEMBERS.map((member) => ({ member })),
          });
        }}
      />
    );
  }

  if (!houseState.claimedMemberId) {
    return (
      <ClaimMemberScreen
        houseName={houseInfo.name}
        members={members}
        avatars={avatarsRecord}
        claimedMemberIds={houseState.claimedMemberIds}
        onClaimMember={async (memberId) => {
          await claimMember({ memberId });
        }}
        onSaveAndClaimMember={async (member, traits) => {
          await saveAndClaimMember({ member, traits });
        }}
        onSignOut={onSignOut}
      />
    );
  }

  const claimedMember = members.find((m) => m.id === houseState.claimedMemberId) ?? null;

  return (
    <HouseWorkspace
      key={houseScope}
      mode="account"
      hasConvex={true}
      houseScope={houseScope}
      houseInfo={{
        ...houseInfo,
        claimedMemberName: claimedMember?.name ?? null,
      }}
      accountTourCompleted={houseState.tourCompleted}
      onCompleteAccountTour={async () => {
        await completeTourMutation({});
      }}
      syncedMemberAdapter={syncedAdapter}
      syncedChatAdapter={syncedChatAdapter}
      syncedPetAdapter={syncedPetAdapter}
      syncedMemoryAdapter={syncedMemoryAdapter}
      reminders={mappedReminders}
      onSendGift={async (input) => {
        await sendGiftMutation(input);
      }}
      onScheduleReminder={async (input) => {
        const trimmed = input.text.trim();
        if (!trimmed) {
          throw new Error('Please enter a reminder.');
        }
        const result = await translateAndSpeakMessage({
          text: trimmed,
          targetLanguageCode: input.targetLanguageCode,
          speaker: input.speaker,
        });
        const audioBlob = base64ToWavBlob(result.audioBase64);
        const uploadUrl = await generateUploadUrl({});
        const uploadRes = await fetch(uploadUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'audio/wav' },
          body: audioBlob,
        });
        const audioStorageId = await parseUploadStorageResponse(
          uploadRes,
          'Could not upload reminder audio to storage.',
        );
        await createReminderMutation({
          threadId: input.threadId,
          recipientLabel: input.recipientLabel,
          originalText: trimmed,
          translatedText: result.translatedText,
          targetLanguageCode: result.targetLanguageCode,
          speaker: input.speaker,
          remindAt: input.remindAt,
          audioStorageId,
        });
      }}
      onCancelReminder={async (reminderId) => {
        await cancelReminderMutation({
          reminderId: reminderId as Id<'reminders'>,
        });
      }}
      onSignOut={onSignOut}
    />
  );
}

interface AccountSyncErrorBoundaryProps {
  children: ReactNode;
  onTryDemo: () => Promise<string | null> | void;
  onSignOut: () => Promise<void>;
}

const MAX_AUTO_RETRIES = 3;
const AUTO_RETRY_COOLDOWN_MS = 3000;

interface AccountSyncErrorBoundaryState {
  errorMessage: string | null;
  retryCount: number;
  autoRetryCount: number;
}

class AccountSyncErrorBoundary extends Component<
  AccountSyncErrorBoundaryProps,
  AccountSyncErrorBoundaryState
> {
  state: AccountSyncErrorBoundaryState = {
    errorMessage: null,
    retryCount: 0,
    autoRetryCount: 0,
  };

  private lastAutoRetryAt = 0;

  static getDerivedStateFromError(error: Error): Partial<AccountSyncErrorBoundaryState> {
    return {
      errorMessage: error.message || 'Could not load house sync from Convex.',
    };
  }

  componentDidMount(): void {
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('online', this.handleOnline);
  }

  componentWillUnmount(): void {
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('online', this.handleOnline);
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[house-sync] query error:', error, info.componentStack);
  }

  private handleVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') {
      this.tryAutoRetry();
    }
  };

  private handleOnline = (): void => {
    if (document.visibilityState !== 'hidden') {
      this.tryAutoRetry();
    }
  };

  private tryAutoRetry(): void {
    const { errorMessage, autoRetryCount } = this.state;
    if (!errorMessage) return;
    if (/Could not find public function/i.test(errorMessage)) return;
    if (autoRetryCount >= MAX_AUTO_RETRIES) return;
    const now = Date.now();
    if (now - this.lastAutoRetryAt < AUTO_RETRY_COOLDOWN_MS) return;
    this.lastAutoRetryAt = now;
    this.setState((prev) => ({
      errorMessage: null,
      retryCount: prev.retryCount + 1,
      autoRetryCount: prev.autoRetryCount + 1,
    }));
  }

  render() {
    if (this.state.errorMessage) {
      const isMissingFunction = /Could not find public function/i.test(
        this.state.errorMessage,
      );
      const isDynamicImportError =
        /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(
          this.state.errorMessage,
        );
      return (
        <div className="w-full h-[var(--app-vvh,100dvh)] bg-[#eae4d3] flex items-center justify-center p-4">
          <div className="w-full max-w-[420px] bg-[#f6f2e8] pixel-box p-5 flex flex-col gap-3">
            <h1 className="font-pixel-display text-xs text-[#1d1b18]">
              {isMissingFunction
                ? 'CONVEX DEPLOY NEEDED'
                : isDynamicImportError
                  ? 'APP UPDATE READY'
                  : 'SYNC ERROR'}
            </h1>
            <p className="font-pixel-body text-xl text-[#575045] leading-snug">
              {isMissingFunction
                ? 'The latest Convex backend functions are not deployed yet. Push to main or run npx convex deploy, then tap Retry.'
                : isDynamicImportError
                  ? 'A screen failed to load after an update. Tap Retry to refresh.'
                  : this.state.errorMessage}
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (isDynamicImportError) {
                    window.location.reload();
                    return;
                  }
                  this.lastAutoRetryAt = 0;
                  this.setState((prev) => ({
                    errorMessage: null,
                    retryCount: prev.retryCount + 1,
                    autoRetryCount: 0,
                  }));
                }}
                className="pixel-btn-primary w-full min-h-[42px] font-pixel-display text-[10px] cursor-pointer"
              >
                RETRY
              </button>
              <button
                type="button"
                onClick={() => {
                  void this.props.onTryDemo();
                }}
                className="pixel-btn-surface w-full min-h-[40px] font-pixel-display text-[9px] cursor-pointer"
              >
                TRY LIVE HOUSE INSTEAD
              </button>
              <button
                type="button"
                onClick={() => {
                  void this.props.onSignOut();
                }}
                className="pixel-btn-surface w-full min-h-[40px] font-pixel-display text-[9px] cursor-pointer"
              >
                SIGN OUT
              </button>
            </div>
          </div>
        </div>
      );
    }

    return <div key={this.state.retryCount}>{this.props.children}</div>;
  }
}

function ConvexGate() {
  const { hasChosenLanguage, t } = useI18n();
  const { isLoading, isAuthenticated } = useConvexAuth();
  const authToken = useAuthToken();
  const { setSession, signOut } = useAuthActions();
  const startDemoHouse = useMutation(api.auth.startDemoHouse);
  const [demoMode, setDemoMode] = useState<boolean>(() => getStoredDemoModeFlag());
  const [signingOutImmediate, setSigningOutImmediate] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const rawMyHouse = useQuery(api.houses.getMyHouse, isAuthenticated ? {} : 'skip');
  const lastHouseRef = useRef<
    Exclude<typeof rawMyHouse, undefined | null> | null
  >(null);
  const signingOutRef = useRef(false);

  useEffect(() => {
    if (signingOutImmediate && !isLoading && !isAuthenticated && !authToken) {
      signingOutRef.current = false;
      setSigningOutImmediate(false);
    }
  }, [signingOutImmediate, isLoading, isAuthenticated, authToken]);

  if (!isLoading && !isAuthenticated && !authToken) {
    signingOutRef.current = false;
    lastHouseRef.current = null;
  } else if (isAuthenticated && !isLoading && rawMyHouse === null) {
    lastHouseRef.current = null;
  } else if (!signingOutRef.current && rawMyHouse) {
    lastHouseRef.current = rawMyHouse;
  }

  const myHouse =
    signingOutRef.current || signingOutImmediate
      ? undefined
      : (rawMyHouse ?? lastHouseRef.current ?? undefined);

  const handleEnterDemo = async (): Promise<string | null> => {
    setSignOutError(null);
    try {
      const result = await startDemoHouse({});
      if (result.status !== 'complete') {
        return t('auth.err.demoDailyLimit');
      }
      lastHouseRef.current = null;
      setStoredDemoModeFlag(false);
      setDemoMode(false);
      await setSession(result.tokens);
      return null;
    } catch {
      return t('auth.err.demoFailed');
    }
  };

  const handleExitDemo = () => {
    try {
      window.sessionStorage.removeItem('aangan_demo_tour_done_local');
    } catch {
      // Ignore sessionStorage errors
    }
    setStoredDemoModeFlag(false);
    setDemoMode(false);
  };

  const handleSignOut = async () => {
    setSignOutError(null);
    signingOutRef.current = true;
    setSigningOutImmediate(true);
    lastHouseRef.current = null;
    setStoredDemoModeFlag(false);
    setDemoMode(false);
    try {
      await signOut();
    } catch {
      signingOutRef.current = false;
      setSigningOutImmediate(false);
      setSignOutError(t('auth.err.signOutFailed'));
      throw new Error(t('auth.err.signOutFailed'));
    }
  };

  const signOutBanner = signOutError ? (
    <div
      role="alert"
      className="fixed top-[max(12px,env(safe-area-inset-top))] inset-x-3 z-[80] max-w-md mx-auto bg-[#fbe8e5] border-2 border-[#701c11] px-3 py-2 shadow-[3px_3px_0_#1d1b18] flex items-center justify-between gap-2"
    >
      <span className="font-pixel-body text-lg leading-snug text-[#701c11]">{signOutError}</span>
      <button
        type="button"
        onClick={() => setSignOutError(null)}
        aria-label={t('common.back')}
        className="bg-white border-2 border-[#701c11] px-2 py-0.5 font-pixel-display text-[8px] text-[#701c11] cursor-pointer shrink-0"
      >
        X
      </button>
    </div>
  ) : null;

  if (demoMode) {
    setActiveStorageScope('demo');
    return (
      <>
        {signOutBanner}
        <HouseWorkspace
          key="demo"
          mode="demo"
          hasConvex={true}
          onExitDemo={handleExitDemo}
        />
      </>
    );
  }

  if (signingOutImmediate || (!isLoading && !isAuthenticated)) {
    return (
      <>
        {signOutBanner}
        {!hasChosenLanguage ? (
          <LanguageSelectScreen onTryDemo={handleEnterDemo} />
        ) : (
          <AuthScreen onTryDemo={handleEnterDemo} />
        )}
      </>
    );
  }

  if (myHouse) {
    const accountScope = `house_${myHouse.houseId}`;
    setActiveStorageScope(accountScope);
    return (
      <>
        {signOutBanner}
        <AccountSyncErrorBoundary
          key={accountScope}
          onTryDemo={handleEnterDemo}
          onSignOut={handleSignOut}
        >
          <AccountWorkspace
            houseScope={accountScope}
            houseInfo={{
              name: myHouse.name,
              inviteCode: myHouse.inviteCode,
              role: myHouse.role,
              username: myHouse.username,
              isDemo: myHouse.isDemo,
              demoSarvamCalls: myHouse.demoSarvamCalls,
            }}
            onSignOut={handleSignOut}
          />
        </AccountSyncErrorBoundary>
      </>
    );
  }

  if (isLoading) {
    return (
      <>
        {signOutBanner}
        <PixelStatusScreen label="CHECKING SESSION..." />
      </>
    );
  }

  if (myHouse === undefined) {
    return (
      <>
        {signOutBanner}
        <PixelStatusScreen label="LOADING YOUR HOUSE..." />
      </>
    );
  }

  return (
    <>
      {signOutBanner}
      <HouseGateScreen onSignOut={handleSignOut} onTryDemo={handleEnterDemo} />
    </>
  );
}

export default function App({ hasConvex }: { hasConvex: boolean }) {
  const { hasChosenLanguage } = useI18n();

  useEffect(() => {
    const syncViewportHeight = () => {
      const vv = window.visualViewport;
      const height = vv ? vv.height : window.innerHeight;
      if (height > 0) {
        document.documentElement.style.setProperty('--app-vvh', `${Math.round(height)}px`);
      }
    };
    syncViewportHeight();
    window.visualViewport?.addEventListener('resize', syncViewportHeight);
    window.visualViewport?.addEventListener('scroll', syncViewportHeight);
    window.addEventListener('resize', syncViewportHeight);
    return () => {
      window.visualViewport?.removeEventListener('resize', syncViewportHeight);
      window.visualViewport?.removeEventListener('scroll', syncViewportHeight);
      window.removeEventListener('resize', syncViewportHeight);
    };
  }, []);

  if (!hasConvex) {
    if (!hasChosenLanguage) {
      return <LanguageSelectScreen onTryDemo={() => {}} />;
    }
    setActiveStorageScope('demo');
    return <HouseWorkspace key="demo" mode="demo" hasConvex={false} />;
  }

  return <ConvexGate />;
}
