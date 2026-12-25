import React, { useEffect } from 'react';
import { PixelCloseIcon } from '../pixel/PixelIcons';

interface SettingsModalProps {
  isOpen: boolean;
  savedPetCount: number;
  onClearSavedPets: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  savedPetCount,
  onClearSavedPets,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1b18]/75 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[390px] bg-[#f6f2e8] border-2 border-[#1d1b18] pixel-box p-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b-2 border-[#1d1b18] pb-3">
          <h2
            id="settings-modal-title"
            className="font-pixel-display text-xs text-[#1d1b18]"
          >
            SETTINGS
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="pixel-btn-surface min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer shrink-0"
          >
            <PixelCloseIcon className="w-4 h-4 text-[#1d1b18]" />
          </button>
        </div>

        <div className="my-4 bg-[#d4deb3] border-2 border-[#1d1b18] p-4 text-center flex flex-col gap-2">
          <p className="font-pixel-display text-[10px] text-[#1e2819]">
            SAVED PETS (INDEXEDDB): {savedPetCount}
          </p>
          <p className="font-pixel-body text-xl text-[#1e2819]">
            Audio and display settings not connected yet.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          {savedPetCount > 0 ? (
            <button
              type="button"
              onClick={onClearSavedPets}
              className="pixel-btn-primary w-full min-h-[44px] font-pixel-display text-[10px] cursor-pointer"
            >
              CLEAR SAVED PETS
            </button>
          ) : null}

          <button
            type="button"
            onClick={onClose}
            className="pixel-btn-surface w-full min-h-[44px] font-pixel-display text-xs cursor-pointer"
          >
            BACK
          </button>
        </div>
      </div>
    </div>
  );
};
