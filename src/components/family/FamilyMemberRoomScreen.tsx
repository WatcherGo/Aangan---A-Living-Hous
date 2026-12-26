import React from 'react';
import { FamilyMember, SARVAM_LANGUAGES } from '../../types/family';
import { PixelChatNavIcon } from '../pixel/PixelIcons';

interface FamilyMemberRoomScreenProps {
  member: FamilyMember;
  onOpenChat: (member: FamilyMember) => void;
}

function getLanguageLabel(code: FamilyMember['defaultLanguageCode']): string {
  return SARVAM_LANGUAGES.find((lang) => lang.code === code)?.label || code;
}

export const FamilyMemberRoomScreen: React.FC<FamilyMemberRoomScreenProps> = ({
  member,
  onOpenChat,
}) => {
  const languageLabel = getLanguageLabel(member.defaultLanguageCode);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 flex items-center justify-center">
      <section className="w-full max-w-md bg-[#f6f2e8] pixel-box p-6 flex flex-col items-center text-center gap-4">
        <div
          className="w-16 h-16 border-2 border-[#1d1b18] flex items-center justify-center font-pixel-display text-2xl text-[#f6f2e8]"
          style={{ backgroundColor: member.badgeColor }}
          aria-hidden="true"
        >
          {member.name.slice(0, 1).toUpperCase()}
        </div>

        <div className="flex flex-col gap-1">
          <h2 className="font-pixel-display text-base text-[#1d1b18]">
            {member.name}
          </h2>
          <p className="font-pixel-body text-2xl leading-none text-[#575045]">
            {member.relation} · {languageLabel}
          </p>
        </div>

        <p className="font-pixel-body text-xl leading-snug text-[#575045] border-t-2 border-[#d5cdba] pt-3 w-full">
          Send a voice or text note translated into {languageLabel}. Personal 3D room tools will appear here next.
        </p>

        <button
          type="button"
          onClick={() => onOpenChat(member)}
          className="pixel-btn-primary min-h-[48px] w-full px-5 flex items-center justify-center gap-2.5 font-pixel-display text-xs tracking-wide whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
        >
          <PixelChatNavIcon className="w-4 h-4 shrink-0" />
          <span>CHAT WITH {member.name.toUpperCase()}</span>
        </button>
      </section>
    </div>
  );
};
