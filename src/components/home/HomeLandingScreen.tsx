import React, { useState } from 'react';
import familyPetHomeImg from '../../assets/images/family_pet_home_1798216022117.jpg';
import { PixelFamilyNavIcon } from '../pixel/PixelIcons';

interface HomeLandingScreenProps {
  onOpenFamily: () => void;
}

export const HomeLandingScreen: React.FC<HomeLandingScreenProps> = ({ onOpenFamily }) => {
  const [imageError, setImageError] = useState(false);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 py-5 sm:py-8">
      <div className="w-full max-w-4xl mx-auto flex flex-col items-center text-center gap-5 sm:gap-6 pb-4">
        <header className="flex flex-col items-center gap-2 max-w-2xl">
          <p className="font-pixel-body text-lg sm:text-xl text-[#575045]">
            One Shared House · Call Family More
          </p>
          <h2 className="font-pixel-display text-2xl sm:text-4xl tracking-wide text-[#1d1b18] text-balance leading-tight">
            Aangan
          </h2>
          <p className="font-pixel-body text-xl sm:text-2xl leading-snug text-[#575045]">
            One cozy house where the whole family and pet gather in the same living room, with personal rooms inside.
          </p>
        </header>

        <figure className="w-full bg-[#f6f2e8] pixel-box p-2 sm:p-3">
          {imageError ? (
            <div
              role="img"
              aria-label="Family and pet illustration placeholder"
              className="w-full aspect-video bg-[#d4deb3] border-2 border-[#1d1b18] flex flex-col items-center justify-center gap-3 p-6"
            >
              <PixelFamilyNavIcon className="w-12 h-12 text-[#1e2819]" />
              <span className="font-pixel-display text-xs text-[#1e2819]">
                AANGAN FAMILY HOME
              </span>
            </div>
          ) : (
            <img
              src={familyPetHomeImg}
              alt="Multi-generational family sitting together with their golden dog in a sunlit pixel living room"
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="w-full aspect-video object-cover border-2 border-[#1d1b18] pixel-img block"
            />
          )}
        </figure>

        <div className="flex flex-col items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onOpenFamily}
            className="pixel-btn-primary min-h-[48px] px-6 py-3 font-pixel-display text-xs sm:text-sm tracking-wide whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
          >
            VISIT FAMILY ROOMS
          </button>
          <p className="font-pixel-body text-xl text-[#575045]">
            Amma · Appa · Aarav · Diya · Dadi
          </p>
        </div>
      </div>
    </div>
  );
};
