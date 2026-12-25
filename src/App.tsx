import { useEffect, useState } from 'react';
import { PhotoUploadScreen } from './components/create/PhotoUploadScreen';
import { VideoCaptureScreen } from './components/create/VideoCaptureScreen';
import { ChatScreen } from './components/chat/ChatScreen';
import { FamilyListScreen } from './components/family/FamilyListScreen';
import { HomeLandingScreen } from './components/home/HomeLandingScreen';
import { PixelBottomNavbar } from './components/layout/PixelBottomNavbar';
import { PixelHeader } from './components/layout/PixelHeader';
import { PlaceholderTabScreen } from './components/layout/PlaceholderTabScreen';
import { SandboxGameScreen } from './components/sandbox/SandboxGameScreen';
import { SettingsModal } from './components/stubs/SettingsModal';
import { clearAllPets, getSavedPets, savePet } from './services/storage';
import { FamilyMember, SAMPLE_FAMILY_MEMBERS } from './types/family';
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
  const [createScreen, setCreateScreen] = useState<CreateSubScreen>('none');
  const [savedPets, setSavedPets] = useState<SavedPet[]>([]);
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
    if (!selectedMember) {
      setSelectedMember(SAMPLE_FAMILY_MEMBERS[0]);
    }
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
  };

  const orderedPhotos: PetPhoto[] = (['front', 'side', 'back', 'extra'] as PhotoAngle[])
    .map((angle) => draftPhotos[angle])
    .filter((photo): photo is PetPhoto => Boolean(photo));

  const showPersonalRoom =
    createScreen === 'none' && activeNavTab === 'family' && selectedMember !== null;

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
        ) : showPersonalRoom && selectedMember ? (
          <SandboxGameScreen
            activePet={activePet}
            roomOwnerName={selectedMember.name}
            hasBottomNav
            onBackFromPersonalRoom={() => setSelectedMember(null)}
            onBackToUploadSetup={() => setCreateScreen('upload-photos')}
          />
        ) : (
          <>
            <PixelHeader
              title={NAV_TITLES[activeNavTab]}
              onOpenSettings={activeNavTab === 'home' ? () => setSettingsOpen(true) : undefined}
            />
            <main className="flex-1 min-h-0 flex flex-col">
              {activeNavTab === 'home' ? (
                <HomeLandingScreen onOpenFamily={() => handleSelectNavTab('family')} />
              ) : activeNavTab === 'chat' ? (
                <ChatScreen
                  members={SAMPLE_FAMILY_MEMBERS}
                  onVisitMemberRoom={(member) => {
                    setActiveNavTab('family');
                    setSelectedMember(member);
                  }}
                />
              ) : activeNavTab === 'family' ? (
                <FamilyListScreen
                  members={SAMPLE_FAMILY_MEMBERS}
                  onSelectMember={(member) => setSelectedMember(member)}
                />
              ) : (
                <PlaceholderTabScreen tab={activeNavTab} />
              )}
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
