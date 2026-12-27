import { useEffect, useState } from 'react';
import { useAuthActions } from '@convex-dev/auth/react';
import { useConvexAuth, useQuery } from 'convex/react';
import { api } from '../convex/_generated/api';
import { AuthScreen } from './components/auth/AuthScreen';
import { HouseGateScreen } from './components/auth/HouseGateScreen';
import { ItemCaptureScreen } from './components/item-builder/ItemCaptureScreen';
import { PhotoUploadScreen } from './components/create/PhotoUploadScreen';
import { VideoCaptureScreen } from './components/create/VideoCaptureScreen';
import { ChatScreen } from './components/chat/ChatScreen';
import { FamilyListScreen } from './components/family/FamilyListScreen';
import { PixelBottomNavbar } from './components/layout/PixelBottomNavbar';
import { PixelHeader } from './components/layout/PixelHeader';
import {
  CreatedOnboardingMember,
  OnboardingScreen,
} from './components/onboarding/OnboardingScreen';
import { RoomSwitcherItem, SandboxGameScreen } from './components/sandbox/SandboxGameScreen';
import { HouseAccountInfo, SettingsModal } from './components/stubs/SettingsModal';
import { clearAllPets, getSavedPets, savePet } from './services/storage';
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
  getStoredDemoModeFlag,
  setActiveStorageScope,
  setStoredDemoModeFlag,
} from './services/storageScope';
import {
  DEFAULT_PET_MEMBER,
  FamilyMember,
  HumanAppearanceTraits,
  LIVING_ROOM_ID,
  SAMPLE_FAMILY_MEMBERS,
} from './types/family';
import { ItemVoiceStory, PendingItemPlacement, PlacedRoomItem } from './types/itemCapture';
import { BottomNavTab } from './types/navigation';
import { EphemeralVideoClip, PetPhoto, PhotoAngle, SavedPet } from './types/pet';

type CreateSubScreen = 'none' | 'upload-photos' | 'capture-video';

const NAV_TITLES: Record<BottomNavTab, string> = {
  home: 'AANGAN',
  chat: 'CHAT',
  build: 'BUILD',
  family: 'FAMILY',
};

interface HouseWorkspaceProps {
  mode: 'demo' | 'account';
  hasConvex: boolean;
  houseInfo?: HouseAccountInfo | null;
  onSignOut?: () => Promise<void> | void;
  onExitDemo?: () => void;
}

function HouseWorkspace({
  mode,
  hasConvex,
  houseInfo,
  onSignOut,
  onExitDemo,
}: HouseWorkspaceProps) {
  const [onboardingDone, setOnboardingDone] = useState<boolean>(() => hasCompletedOnboarding());
  const [membersHydrated, setMembersHydrated] = useState<boolean>(false);
  const [activeNavTab, setActiveNavTab] = useState<BottomNavTab>('home');
  const [selectedMember, setSelectedMember] = useState<FamilyMember | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string>(LIVING_ROOM_ID);
  const [chatMemberId, setChatMemberId] = useState<string | null>(null);
  const [createScreen, setCreateScreen] = useState<CreateSubScreen>('none');
  const [savedPets, setSavedPets] = useState<SavedPet[]>([]);
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>(() =>
    hasCompletedOnboarding() ? [] : SAMPLE_FAMILY_MEMBERS,
  );
  const [placedItems, setPlacedItems] = useState<PlacedRoomItem[]>([]);
  const [humanAvatars, setHumanAvatars] = useState<Record<string, HumanAppearanceTraits>>({});
  const [pendingPlacement, setPendingPlacement] = useState<PendingItemPlacement | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Draft multi-angle photos (downscaled <= 384x384 in memory, cleared on save)
  const [draftPhotos, setDraftPhotos] = useState<Partial<Record<PhotoAngle, PetPhoto>>>({});
  const [petNameDraft, setPetNameDraft] = useState('');
  // Ephemeral video clip held strictly in memory (never persisted to storage)
  const [videoClip, setVideoClip] = useState<EphemeralVideoClip | null>(null);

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

    getFamilyMembers()
      .then((members) => {
        if (mounted) {
          setFamilyMembers(members);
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
          setHumanAvatars(avatars);
        }
      })
      .catch(() => {
        // IndexedDB unavailable; keep avatars in memory only
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (videoClip?.objectUrl) {
        URL.revokeObjectURL(videoClip.objectUrl);
      }
    };
  }, [videoClip]);

  const activePet = savedPets.length > 0 ? savedPets[0] : null;
  const petMember: FamilyMember = activePet
    ? { ...DEFAULT_PET_MEMBER, name: activePet.name }
    : DEFAULT_PET_MEMBER;

  const handleSetPhoto = (angle: PhotoAngle, photo: PetPhoto) => {
    setDraftPhotos((prev) => ({ ...prev, [angle]: photo }));
  };

  const handleRemovePhoto = (angle: PhotoAngle) => {
    setDraftPhotos((prev) => {
      const next = { ...prev };
      delete next[angle];
      return next;
    });
  };

  const handleSetVideoClip = (nextClip: EphemeralVideoClip) => {
    setVideoClip((prev) => {
      if (prev?.objectUrl) {
        URL.revokeObjectURL(prev.objectUrl);
      }
      return nextClip;
    });
  };

  const handleClearVideoClip = () => {
    setVideoClip((prev) => {
      if (prev?.objectUrl) {
        URL.revokeObjectURL(prev.objectUrl);
      }
      return null;
    });
  };

  const handlePetCreated = async (newPet: SavedPet) => {
    await savePet(newPet);
    setSavedPets((prev) => [newPet, ...prev.filter((p) => p.id !== newPet.id)]);
    setDraftPhotos({});
    setPetNameDraft('');
    handleClearVideoClip();
    setCreateScreen('none');
    setActiveNavTab('family');
    setSelectedMember({ ...DEFAULT_PET_MEMBER, name: newPet.name });
    setActiveRoomId(LIVING_ROOM_ID);
  };

  const handleClearSavedPets = async () => {
    await clearAllPets();
    setSavedPets([]);
    setSettingsOpen(false);
  };

  const handleCreateBack = () => {
    if (createScreen === 'capture-video') {
      handleClearVideoClip();
      setCreateScreen('upload-photos');
      return;
    }
    if (createScreen === 'upload-photos') {
      setCreateScreen('none');
    }
  };

  const handleSelectNavTab = (tab: BottomNavTab) => {
    if (createScreen !== 'none') {
      handleClearVideoClip();
      setCreateScreen('none');
    }
    setActiveNavTab(tab);
    setSelectedMember(null);
    setChatMemberId(null);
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

  const navigateToRoom = (roomId: string) => {
    if (createScreen !== 'none') {
      handleClearVideoClip();
      setCreateScreen('none');
    }
    setChatMemberId(null);
    setActiveRoomId(roomId);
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

  const pickWallSlotX = (roomId: string): number => {
    const existingCount = placedItems.filter(
      (item) => item.roomId === roomId && item.spot === 'wall',
    ).length;
    const slots = [-1.55, 2.05, -0.45, -2.35, 1.8];
    return slots[existingCount % slots.length];
  };

  const handlePlaceItemFromBuild = (placement: PendingItemPlacement) => {
    if (placement.spot === 'wall') {
      const newItem: PlacedRoomItem = {
        id: makeItemId(),
        roomId: placement.roomId,
        name: placement.name,
        spot: 'wall',
        pngDataUrl: placement.pngDataUrl,
        x: pickWallSlotX(placement.roomId),
        y: 1.92,
        z: -3.14,
        createdAtIso: new Date().toISOString(),
      };
      setPlacedItems((prev) => [newItem, ...prev]);
      void savePlacedItem(newItem).catch((err) => {
        console.warn('[room-items] save failed:', err instanceof Error ? err.message : err);
      });
      setPendingPlacement(null);
      navigateToRoom(placement.roomId);
      return;
    }

    // Floor, table, and shelf items use tap-floor placement for now
    setPendingPlacement(placement);
    navigateToRoom(placement.roomId);
  };

  const handlePlaceOnFloor = (x: number, y: number, z: number) => {
    if (!pendingPlacement) return;
    const newItem: PlacedRoomItem = {
      id: makeItemId(),
      roomId: pendingPlacement.roomId,
      name: pendingPlacement.name,
      spot: pendingPlacement.spot,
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
    setPlacedItems((prev) => prev.filter((item) => item.id !== id));
    void deletePlacedItem(id).catch((err) => {
      console.warn('[room-items] delete failed:', err instanceof Error ? err.message : err);
    });
  };

  const handleSaveItemStory = (id: string, story: ItemVoiceStory) => {
    setPlacedItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, story } : item)),
    );
    void updatePlacedItemStory(id, story).catch((err) => {
      console.warn('[room-items] story save failed:', err instanceof Error ? err.message : err);
    });
  };

  const handleSaveMemberAvatar = async (memberId: string, traits: HumanAppearanceTraits) => {
    setHumanAvatars((prev) => ({ ...prev, [memberId]: traits }));
    try {
      await saveHumanAvatar(memberId, traits);
    } catch (err) {
      console.warn('[avatars] save failed:', err instanceof Error ? err.message : err);
    }
  };

  const handleDeleteMemberAvatar = async (memberId: string) => {
    setHumanAvatars((prev) => {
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
    const saved = await saveFamilyMember(member);
    setFamilyMembers((prev) =>
      isNew
        ? [...prev, saved]
        : prev.map((entry) => (entry.id === saved.id ? saved : entry)),
    );
    if (isNew) {
      const starterTraits = suggestTraitsForMember(saved);
      setHumanAvatars((prev) => ({ ...prev, [saved.id]: starterTraits }));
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
    await deleteFamilyMember(memberId);
    setFamilyMembers((prev) => prev.filter((member) => member.id !== memberId));
    setHumanAvatars((prev) => {
      const next = { ...prev };
      delete next[memberId];
      return next;
    });
    void deleteHumanAvatar(memberId).catch(() => {});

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

  const handleCompleteOnboarding = async (entries: CreatedOnboardingMember[]) => {
    const nextMembers = entries.map((entry) => entry.member);
    let savedMembers = nextMembers;
    try {
      savedMembers = await replaceAllFamilyMembers(nextMembers);
    } catch (err) {
      console.warn('[onboarding] members save failed:', err instanceof Error ? err.message : err);
    }

    const avatarEntries: Record<string, HumanAppearanceTraits> = {};
    for (const entry of entries) {
      avatarEntries[entry.member.id] = entry.traits;
      try {
        await saveHumanAvatar(entry.member.id, entry.traits);
      } catch (err) {
        console.warn('[onboarding] avatar save failed:', err instanceof Error ? err.message : err);
      }
    }

    markOnboardingCompleted();
    setFamilyMembers(savedMembers);
    setHumanAvatars((prev) => ({ ...prev, ...avatarEntries }));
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
    markOnboardingCompleted();
    setFamilyMembers(sampleMembers);
    setMembersHydrated(true);
    setActiveRoomId(LIVING_ROOM_ID);
    setActiveNavTab('home');
    setSelectedMember(null);
    setChatMemberId(null);
    setOnboardingDone(true);
  };

  const handleSelectRoom = (roomId: string) => {
    setActiveRoomId(roomId);
    if (pendingPlacement && pendingPlacement.roomId !== roomId) {
      setPendingPlacement(null);
    }
    if (activeNavTab === 'family') {
      if (roomId === LIVING_ROOM_ID) {
        setSelectedMember(petMember);
      } else {
        const nextMember = familyMembers.find((member) => member.id === roomId) ?? null;
        setSelectedMember(nextMember);
      }
    }
  };

  const orderedPhotos: PetPhoto[] = (['front', 'side', 'back', 'extra'] as PhotoAngle[])
    .map((angle) => draftPhotos[angle])
    .filter((photo): photo is PetPhoto => Boolean(photo));

  const showHomeRoom = createScreen === 'none' && activeNavTab === 'home';
  const showFamilyRoom =
    createScreen === 'none' && activeNavTab === 'family' && selectedMember !== null;

  const activeRoomMember =
    activeRoomId === LIVING_ROOM_ID
      ? null
      : familyMembers.find((member) => member.id === activeRoomId) ?? null;

  if (!onboardingDone) {
    return (
      <OnboardingScreen
        onComplete={handleCompleteOnboarding}
        onSkip={handleSkipOnboarding}
      />
    );
  }

  if (!membersHydrated) {
    return <div className="w-full h-dvh bg-[#eae4d3]" />;
  }

  return (
    <div className="w-full h-dvh bg-[#eae4d3] flex flex-col overflow-hidden">
      {/* Reserve exact bottom space for fixed pixel navbar so content is never covered */}
      <div className="flex-1 min-h-0 flex flex-col pb-[calc(58px+env(safe-area-inset-bottom))]">
        {createScreen !== 'none' ? (
          <>
            <PixelHeader
              title={createScreen === 'upload-photos' ? 'CREATE PET' : 'BEHAVIOR CLIP'}
              onBack={handleCreateBack}
            />
            <main className="flex-1 min-h-0 flex flex-col">
              {createScreen === 'upload-photos' ? (
                <PhotoUploadScreen
                  photos={draftPhotos}
                  onSetPhoto={handleSetPhoto}
                  onRemovePhoto={handleRemovePhoto}
                  onNext={() => setCreateScreen('capture-video')}
                />
              ) : (
                <VideoCaptureScreen
                  photos={orderedPhotos}
                  videoClip={videoClip}
                  petNameDraft={petNameDraft}
                  onChangePetNameDraft={setPetNameDraft}
                  onSetVideoClip={handleSetVideoClip}
                  onClearVideoClip={handleClearVideoClip}
                  onPetCreated={handlePetCreated}
                />
              )}
            </main>
          </>
        ) : showHomeRoom || showFamilyRoom ? (
          <SandboxGameScreen
            key={activeRoomId}
            roomKey={activeRoomId}
            isMemberRoom={activeRoomMember !== null}
            roomColorOverrides={activeRoomMember?.roomColors}
            activePet={activePet}
            roomOwnerName={activeRoomMember ? activeRoomMember.name : 'LIVING ROOM'}
            switcherItems={roomSwitcherItems}
            activeRoomId={activeRoomId}
            onSelectRoom={handleSelectRoom}
            hasBottomNav
            onOpenSettings={showHomeRoom ? () => setSettingsOpen(true) : undefined}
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
            onBackToUploadSetup={() => setCreateScreen('upload-photos')}
            placedItems={placedItems.filter((item) => item.roomId === activeRoomId)}
            pendingItemName={
              pendingPlacement && pendingPlacement.roomId === activeRoomId
                ? pendingPlacement.name
                : null
            }
            onPlaceOnFloor={handlePlaceOnFloor}
            onCancelPlacement={() => setPendingPlacement(null)}
            onDeletePlacedItem={handleDeletePlacedItem}
            onSaveItemStory={handleSaveItemStory}
            memberAvatarTraits={
              activeRoomMember ? humanAvatars[activeRoomMember.id] ?? null : null
            }
            onSaveMemberAvatar={
              activeRoomMember
                ? (traits) => handleSaveMemberAvatar(activeRoomMember.id, traits)
                : undefined
            }
            onDeleteMemberAvatar={
              activeRoomMember
                ? () => handleDeleteMemberAvatar(activeRoomMember.id)
                : undefined
            }
          />
        ) : (
          <>
            <PixelHeader title={NAV_TITLES[activeNavTab]} />
            <main className="flex-1 min-h-0 flex flex-col">
              {activeNavTab === 'chat' ? (
                <ChatScreen
                  members={familyMembers}
                  initialMemberId={chatMemberId}
                  onVisitMemberRoom={(member) => {
                    setActiveNavTab('family');
                    setSelectedMember(member);
                    setActiveRoomId(member.kind === 'pet' ? LIVING_ROOM_ID : member.id);
                  }}
                />
              ) : activeNavTab === 'family' ? (
                <FamilyListScreen
                  members={familyMembers}
                  petMember={petMember}
                  petSpriteUrl={activePet?.sprite?.spriteDataUrl}
                  onSelectMember={(member) => {
                    setSelectedMember(member);
                    setActiveRoomId(member.kind === 'pet' ? LIVING_ROOM_ID : member.id);
                  }}
                  onSaveMember={handleSaveFamilyMember}
                  onDeleteMember={handleDeleteFamilyMember}
                  onAddPet={() => setCreateScreen('upload-photos')}
                />
              ) : activeNavTab === 'build' ? (
                <ItemCaptureScreen
                  rooms={roomSwitcherItems}
                  savedItems={placedItems}
                  onPlaceItem={handlePlaceItemFromBuild}
                  onOpenRoom={navigateToRoom}
                  onDeleteItem={handleDeletePlacedItem}
                />
              ) : null}
            </main>
          </>
        )}
      </div>

      <PixelBottomNavbar activeTab={activeNavTab} onSelectTab={handleSelectNavTab} />

      <SettingsModal
        isOpen={settingsOpen}
        savedPetCount={savedPets.length}
        mode={mode}
        hasConvex={hasConvex}
        houseInfo={houseInfo}
        onClearSavedPets={handleClearSavedPets}
        onSignOut={onSignOut}
        onExitDemo={onExitDemo}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

function PixelStatusScreen({ label }: { label: string }) {
  return (
    <div className="w-full h-dvh bg-[#eae4d3] flex items-center justify-center p-4">
      <div className="bg-[#f6f2e8] pixel-box px-6 py-5 text-center">
        <p className="font-pixel-display text-[10px] text-[#1d1b18]">{label}</p>
      </div>
    </div>
  );
}

function ConvexGate() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { signOut } = useAuthActions();
  const [demoMode, setDemoMode] = useState<boolean>(() => getStoredDemoModeFlag());
  const myHouse = useQuery(api.houses.getMyHouse, isAuthenticated ? {} : 'skip');

  const handleEnterDemo = () => {
    setStoredDemoModeFlag(true);
    setDemoMode(true);
  };

  const handleExitDemo = () => {
    setStoredDemoModeFlag(false);
    setDemoMode(false);
  };

  const handleSignOut = async () => {
    setStoredDemoModeFlag(false);
    setDemoMode(false);
    await signOut();
  };

  if (demoMode) {
    setActiveStorageScope('demo');
    return (
      <HouseWorkspace
        key="demo"
        mode="demo"
        hasConvex={true}
        onExitDemo={handleExitDemo}
      />
    );
  }

  if (isLoading) {
    return <PixelStatusScreen label="CHECKING SESSION..." />;
  }

  if (!isAuthenticated) {
    return <AuthScreen onTryDemo={handleEnterDemo} />;
  }

  if (myHouse === undefined) {
    return <PixelStatusScreen label="LOADING YOUR HOUSE..." />;
  }

  if (myHouse === null) {
    return <HouseGateScreen onSignOut={handleSignOut} onTryDemo={handleEnterDemo} />;
  }

  const accountScope = `house_${myHouse.houseId}`;
  setActiveStorageScope(accountScope);
  return (
    <HouseWorkspace
      key={accountScope}
      mode="account"
      hasConvex={true}
      houseInfo={{
        name: myHouse.name,
        inviteCode: myHouse.inviteCode,
        role: myHouse.role,
        username: myHouse.username,
      }}
      onSignOut={handleSignOut}
    />
  );
}

export default function App({ hasConvex }: { hasConvex: boolean }) {
  if (!hasConvex) {
    setActiveStorageScope('demo');
    return <HouseWorkspace key="demo" mode="demo" hasConvex={false} />;
  }

  return <ConvexGate />;
}
