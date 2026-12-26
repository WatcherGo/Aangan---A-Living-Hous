import React, { useState } from 'react';
import { FamilyMember } from '../../types/family';
import { PixelChevronRightIcon, PixelWalkPawIcon } from '../pixel/PixelIcons';
import { FamilyMemberModal } from './FamilyMemberModal';

interface FamilyListScreenProps {
  members: FamilyMember[];
  petMember: FamilyMember | null;
  petSpriteUrl?: string;
  onSelectMember: (member: FamilyMember) => void;
  onSaveMember: (member: FamilyMember, isNew: boolean) => Promise<void> | void;
  onDeleteMember: (memberId: string) => Promise<void> | void;
  onAddPet: () => void;
}

export const FamilyListScreen: React.FC<FamilyListScreenProps> = ({
  members,
  petMember,
  petSpriteUrl,
  onSelectMember,
  onSaveMember,
  onDeleteMember,
  onAddPet,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<FamilyMember | null>(null);

  const openAdd = () => {
    setEditingMember(null);
    setModalOpen(true);
  };

  const openEdit = (member: FamilyMember) => {
    setEditingMember(member);
    setModalOpen(true);
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
      <div className="w-full max-w-2xl mx-auto flex flex-col gap-6 pb-4">
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 pb-1">
            <h2 className="font-pixel-display text-[11px] sm:text-xs text-[#1d1b18]">
              FAMILY MEMBERS
            </h2>
            <button
              type="button"
              onClick={openAdd}
              className="pixel-btn-primary min-h-[36px] px-3 font-pixel-display text-[9px] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
            >
              + ADD MEMBER
            </button>
          </div>

          {members.length === 0 ? (
            <div className="bg-[#f6f2e8] pixel-box p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <p className="font-pixel-body text-xl leading-snug text-[#575045]">
                No family members yet. Add someone to create their room and 3D avatar.
              </p>
              <button
                type="button"
                onClick={openAdd}
                className="pixel-btn-primary min-h-[40px] px-4 font-pixel-display text-[9px] whitespace-nowrap shrink-0 cursor-pointer"
              >
                + ADD MEMBER
              </button>
            </div>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {members.map((member) => (
                <li key={member.id} className="flex items-stretch gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectMember(member)}
                    className="pixel-btn-surface flex-1 min-w-0 min-h-[64px] px-3.5 py-3 flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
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
                  <button
                    type="button"
                    onClick={() => openEdit(member)}
                    aria-label={`Edit ${member.name}`}
                    className="pixel-btn-surface min-h-[64px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer shrink-0"
                  >
                    EDIT
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 pb-1">
            <h2 className="font-pixel-display text-[11px] sm:text-xs text-[#1d1b18]">
              FAMILY PET
            </h2>
            <button
              type="button"
              onClick={onAddPet}
              className="pixel-btn-surface min-h-[36px] px-3 font-pixel-display text-[9px] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
            >
              {petMember ? 'CREATE PET' : 'ADD PET'}
            </button>
          </div>

          {petMember ? (
            <button
              type="button"
              onClick={() => onSelectMember(petMember)}
              className="pixel-btn-surface w-full min-h-[68px] px-3.5 py-3 flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-12 h-12 border-2 border-[#1d1b18] flex items-center justify-center shrink-0 overflow-hidden"
                  style={{ backgroundColor: petSpriteUrl ? '#d4deb3' : petMember.badgeColor }}
                  aria-hidden="true"
                >
                  {petSpriteUrl ? (
                    <img
                      src={petSpriteUrl}
                      alt=""
                      className="w-full h-full object-contain pixel-img"
                    />
                  ) : (
                    <PixelWalkPawIcon className="w-6 h-6 text-[#f6f2e8]" />
                  )}
                </div>

                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-pixel-display text-xs sm:text-sm text-[#1d1b18] truncate">
                    {petMember.name}
                  </span>
                  <span className="font-pixel-body text-xl leading-none text-[#575045] truncate">
                    {petMember.relation} · Open 3D pet room
                  </span>
                </div>
              </div>

              <PixelChevronRightIcon className="w-4 h-4 text-[#1d1b18] shrink-0" />
            </button>
          ) : (
            <div className="bg-[#f6f2e8] pixel-box p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <p className="font-pixel-body text-xl leading-snug text-[#575045]">
                No pet member added yet. Add a pet to unlock the 3D pet game inside Family.
              </p>
              <button
                type="button"
                onClick={onAddPet}
                className="pixel-btn-primary min-h-[44px] px-4 font-pixel-display text-[10px] whitespace-nowrap shrink-0 cursor-pointer"
              >
                ADD PET
              </button>
            </div>
          )}
        </section>
      </div>

      {modalOpen ? (
        <FamilyMemberModal
          initialMember={editingMember}
          onSave={onSaveMember}
          onDelete={onDeleteMember}
          onClose={() => setModalOpen(false)}
        />
      ) : null}
    </div>
  );
};
