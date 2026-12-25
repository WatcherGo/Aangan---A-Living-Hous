import React from 'react';
import { FamilyMember } from '../../types/family';
import { PixelChevronRightIcon } from '../pixel/PixelIcons';

interface FamilyListScreenProps {
  members: FamilyMember[];
  onSelectMember: (member: FamilyMember) => void;
}

export const FamilyListScreen: React.FC<FamilyListScreenProps> = ({
  members,
  onSelectMember,
}) => {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
      <div className="w-full max-w-2xl mx-auto flex flex-col gap-3 pb-4">
        <div className="flex items-baseline justify-between gap-2 pb-1">
          <h2 className="font-pixel-display text-[11px] sm:text-xs text-[#1d1b18]">
            FAMILY MEMBERS
          </h2>
          <span className="font-pixel-body text-xl text-[#575045] whitespace-nowrap">
            Tap a member to enter their room
          </span>
        </div>

        <ul className="flex flex-col gap-2.5">
          {members.map((member) => (
            <li key={member.id}>
              <button
                type="button"
                onClick={() => onSelectMember(member)}
                className="pixel-btn-surface w-full min-h-[64px] px-3.5 py-3 flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-11 h-11 border-2 border-[#1d1b18] flex items-center justify-center shrink-0 font-pixel-display text-sm text-[#f6f2e8]"
                    style={{ backgroundColor: member.badgeColor }}
                    aria-hidden="true"
                  >
                    {member.name.slice(0, 1).toUpperCase()}
                  </div>

                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-pixel-display text-xs sm:text-sm text-[#1d1b18] truncate">
                      {member.name}
                    </span>
                    <span className="font-pixel-body text-xl leading-none text-[#575045] truncate">
                      {member.relation}
                    </span>
                  </div>
                </div>

                <PixelChevronRightIcon className="w-4 h-4 text-[#1d1b18] shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
