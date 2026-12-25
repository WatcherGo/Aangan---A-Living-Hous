import React, { useState } from 'react';
import { PetActionId, SavedPet } from '../../types/pet';
import { PetRoomCanvas, PetRoomState } from './PetRoomCanvas';

interface HomeRoomScreenProps {
  activePet: SavedPet | null;
  onStartCreatePet: () => void;
  onOpenSandbox?: () => void;
}

const THUMB_DECK_ACTIONS: { id: PetActionId; label: string }[] = [
  { id: 'feed', label: 'FEED' },
  { id: 'play', label: 'PLAY' },
  { id: 'pet', label: 'PET' },
  { id: 'sleep', label: 'SLEEP' },
];

export const HomeRoomScreen: React.FC<HomeRoomScreenProps> = ({
  activePet,
  onStartCreatePet,
  onOpenSandbox,
}) => {
  const [roomState, setRoomState] = useState<PetRoomState>('idle');

  const handleThumbAction = (actionId: PetActionId) => {
    if (!activePet) return;
    setRoomState((prev) => (prev === actionId ? 'idle' : actionId));
  };

  const getRoomCaption = (pet: SavedPet): string => {
    if (roomState === 'feed') {
      return `${pet.name.toUpperCase()} · SNACK TIME`;
    }
    if (roomState === 'play') {
      const modeLabel =
        pet.behavior.energyStyle === 'zoomies' || pet.behavior.energyLevel >= 0.7
          ? 'ZOOMIES'
          : (pet.behavior.signatureQuirks[0] ?? 'ball_play').replace(/_/g, ' ').toUpperCase();
      return `${pet.name.toUpperCase()} · ${modeLabel}`;
    }
    if (roomState === 'pet') {
      return `${pet.name.toUpperCase()} · ${pet.behavior.socialStyle.toUpperCase()} BOND`;
    }
    if (roomState === 'sleep') {
      return `${pet.name.toUpperCase()} · ${pet.behavior.idleHabit.replace(/_/g, ' ').toUpperCase()}`;
    }
    return pet.behavior.personalitySummary;
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Top ~75% height: Pixel room canvas area */}
      <section
        aria-label="Pet room"
        className="flex-[3] min-h-0 p-3 flex flex-col"
      >
        <div className="flex-1 min-h-0 bg-[#36332d] border-2 border-[#1d1b18] p-2.5 flex flex-col">
          <div className="flex-1 min-h-0 bg-[#d4deb3] border-2 border-[#1d1b18] p-3 flex flex-col items-center justify-between gap-2">
            {activePet ? (
              <>
                <div className="w-full flex items-center justify-between font-pixel-display text-[9px] text-[#1e2819] shrink-0">
                  <span className="truncate">{activePet.behavior.species.toUpperCase()}</span>
                  <span>{activePet.behavior.energyStyle.toUpperCase()}</span>
                </div>

                <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
                  <PetRoomCanvas pet={activePet} roomState={roomState} />
                </div>

                <div className="w-full bg-[#f6f2e8] border-2 border-[#1d1b18] px-3 py-1.5 text-center shrink-0">
                  <p className="font-pixel-body text-lg leading-tight text-[#1d1b18]">
                    {getRoomCaption(activePet)}
                  </p>
                </div>
              </>
            ) : (
              <div className="w-full h-full border-2 border-dashed border-[#1e2819] flex flex-col items-center justify-center gap-4 p-4 text-center">
                <p className="font-pixel-display text-xs sm:text-sm text-[#1e2819] tracking-wide">
                  NO PET YET
                </p>

                <button
                  type="button"
                  onClick={onStartCreatePet}
                  className="pixel-btn-primary min-h-[48px] px-5 py-3 font-pixel-display text-xs sm:text-sm tracking-wide cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
                >
                  CREATE MY PET
                </button>

                {onOpenSandbox ? (
                  <button
                    type="button"
                    onClick={onOpenSandbox}
                    className="pixel-btn-surface min-h-[40px] px-4 py-2 font-pixel-display text-[10px] tracking-wide cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
                  >
                    PLAY SANDBOX ROOM
                  </button>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Bottom ~25% height: Thumb Deck */}
      <section
        aria-label="Pet actions"
        className="flex-[1] min-h-[120px] bg-[#f6f2e8] border-t-2 border-[#1d1b18] p-3 flex flex-col justify-center"
      >
        <div className="grid grid-cols-2 gap-2.5 h-full max-h-[136px]">
          {THUMB_DECK_ACTIONS.map((action) => {
            const isActive = activePet !== null && roomState === action.id;
            return (
              <button
                key={action.id}
                type="button"
                disabled={!activePet}
                onClick={() => handleThumbAction(action.id)}
                className={`min-h-[44px] font-pixel-display text-[11px] sm:text-xs tracking-wide flex items-center justify-center whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18] ${
                  isActive
                    ? 'bg-[#1d1b18] text-[#f6f2e8] border-2 border-[#1d1b18] cursor-pointer'
                    : 'pixel-btn-surface'
                }`}
              >
                {action.label}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
