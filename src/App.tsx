import { useEffect, useState } from 'react';
import { ItemCaptureScreen } from './components/item-builder/ItemCaptureScreen';
import { PhotoUploadScreen } from './components/create/PhotoUploadScreen';
import { VideoCaptureScreen } from './components/create/VideoCaptureScreen';
import { ChatScreen } from './components/chat/ChatScreen';
import { FamilyListScreen } from './components/family/FamilyListScreen';
import { PixelBottomNavbar } from './components/layout/PixelBottomNavbar';
import { PixelHeader } from './components/layout/PixelHeader';
import { RoomSwitcherItem, SandboxGameScreen } from './components/sandbox/SandboxGameScreen';
import { SettingsModal } from './components/stubs/SettingsModal';
import { clearAllPets, getSavedPets, savePet } from './services/storage';
import {
  deletePlacedItem,
  getPlacedItems,
  savePlacedItem,
} from './services/roomItemsStorage';
import {
  DEFAULT_PET_MEMBER,
  FamilyMember,
  LIVING_ROOM_ID,
  SAMPLE_FAMILY_MEMBERS,
} from './types/family';
import { PendingItemPlacement, PlacedRoomItem } from './types/itemCapture';
import { BottomNavTab } from './types/navigation';
import { EphemeralVideoClip, PetPhoto, PhotoAngle, SavedPet } from './types/pet';

type CreateSubScreen = 'none' | 'upload-photos' | 'capture-video';

const NAV_TITLES: Record<BottomNavTab, string> = {
  home: 'AANGAN',
  chat: 'CHAT',
  build: 'BUILD',
  family: 'FAMILY',
};

export default function App() {
  const [activeNavTab, setActiveNavTab] = useState<BottomNavTab>('home');
  const [selectedMember, setSelectedMember] = useState<FamilyMember | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string>(LIVING_ROOM_ID);
  const [chatMemberId, setChatMemberId] = useState<string | null>(null);
  const [createScreen, setCreateScreen] = useState<CreateSubScreen>('none');
  const [savedPets, setSavedPets] = useState<SavedPet[]>([]);
  const [placedItems, setPlacedItems] = useState<PlacedRoomItem[]>([]);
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
    ...SAMPLE_FAMILY_MEMBERS.map((member) => ({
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
      const nextMember = SAMPLE_FAMILY_MEMBERS.find((member) => member.id === roomId) ?? null;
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

  const handleSelectRoom = (roomId: string) => {
    setActiveRoomId(roomId);
    if (pendingPlacement && pendingPlacement.roomId !== roomId) {
      setPendingPlacement(null);
    }
    if (activeNavTab === 'family') {
      if (roomId === LIVING_ROOM_ID) {
        setSelectedMember(petMember);
      } else {
        const nextMember = SAMPLE_FAMILY_MEMBERS.find((member) => member.id === roomId) ?? null;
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
      : SAMPLE_FAMILY_MEMBERS.find((member) => member.id === activeRoomId) ?? null;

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
          />
        ) : (
          <>
            <PixelHeader title={NAV_TITLES[activeNavTab]} />
            <main className="flex-1 min-h-0 flex flex-col">
              {activeNavTab === 'chat' ? (
                <ChatScreen
                  members={SAMPLE_FAMILY_MEMBERS}
                  initialMemberId={chatMemberId}
                  onVisitMemberRoom={(member) => {
                    setActiveNavTab('family');
                    setSelectedMember(member);
                    setActiveRoomId(member.kind === 'pet' ? LIVING_ROOM_ID : member.id);
                  }}
                />
              ) : activeNavTab === 'family' ? (
                <FamilyListScreen
                  members={SAMPLE_FAMILY_MEMBERS}
                  petMember={petMember}
                  petSpriteUrl={activePet?.sprite?.spriteDataUrl}
                  onSelectMember={(member) => {
                    setSelectedMember(member);
                    setActiveRoomId(member.kind === 'pet' ? LIVING_ROOM_ID : member.id);
                  }}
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
        onClearSavedPets={handleClearSavedPets}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
