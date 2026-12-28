import React, { useState } from 'react';
import { CoatStyle } from '../../types/customization';
import { FamilyMember } from '../../types/family';
import { HousePet, MAX_HOUSE_PETS } from '../../types/pet';
import {
  formatCallBadge,
  getDaysSinceCall,
  isCallOverdue,
} from '../../utils/callCadence';
import { PixelChevronRightIcon } from '../pixel/PixelIcons';
import { FamilyMemberModal } from './FamilyMemberModal';
import { FamilyPetModal } from './FamilyPetModal';

const DOG_COAT_BADGE_COLORS: Record<CoatStyle, { bg: string; text: string; label: string }> = {
  apricot: { bg: '#D9822B', text: '#1d1b18', label: 'Apricot' },
  cream: { bg: '#ECCE94', text: '#1d1b18', label: 'Cream' },
  cocoa: { bg: '#7D4D30', text: '#f6f2e8', label: 'Cocoa' },
  tuxedo: { bg: '#2F333B', text: '#f6f2e8', label: 'Tuxedo' },
  dalmatian: { bg: '#F5F2EA', text: '#1d1b18', label: 'Spotted' },
};

const CAT_COAT_BADGE_COLORS: Record<CoatStyle, { bg: string; text: string; label: string }> = {
  apricot: { bg: '#F27D31', text: '#1d1b18', label: 'Ginger' },
  cream: { bg: '#DFCBB5', text: '#1d1b18', label: 'Sand' },
  cocoa: { bg: '#AC7143', text: '#f6f2e8', label: 'Cinnamon' },
  tuxedo: { bg: '#7392B5', text: '#1d1b18', label: 'Blue Grey' },
  dalmatian: { bg: '#F8F6F0', text: '#C44812', label: 'Calico' },
};

interface FamilyListScreenProps {
  members: FamilyMember[];
  isOwner?: boolean;
  claimedMemberId?: string | null;
  showPhoneField?: boolean;
  onSelectMember: (member: FamilyMember) => void;
  onSaveMember: (member: FamilyMember, isNew: boolean) => Promise<void> | void;
  onDeleteMember: (memberId: string) => Promise<void> | void;
  pets: HousePet[];
  onSavePet: (pet: HousePet, isNew: boolean) => Promise<void> | void;
  onDeletePet: (petId: string) => Promise<void> | void;
  onOpenLivingRoom?: () => void;
}

export const FamilyListScreen: React.FC<FamilyListScreenProps> = ({
  members,
  isOwner = true,
  claimedMemberId = null,
  showPhoneField = true,
  onSelectMember,
  onSaveMember,
  onDeleteMember,
  pets,
  onSavePet,
  onDeletePet,
  onOpenLivingRoom,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<FamilyMember | null>(null);
  const [petModalOpen, setPetModalOpen] = useState(false);
  const [editingPet, setEditingPet] = useState<HousePet | null>(null);

  const canAddPet = pets.length < MAX_HOUSE_PETS;

  const openAdd = () => {
    setEditingMember(null);
    setModalOpen(true);
  };

  const openEdit = (member: FamilyMember) => {
    setEditingMember(member);
    setModalOpen(true);
  };

  const openAddPet = () => {
    if (!canAddPet) return;
    setEditingPet(null);
    setPetModalOpen(true);
  };

  const openEditPet = (pet: HousePet) => {
    setEditingPet(pet);
    setPetModalOpen(true);
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
      <div className="w-full max-w-2xl mx-auto flex flex-col gap-6 pb-4">
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 pb-1">
            <h2 className="font-pixel-display text-[11px] sm:text-xs text-[#1d1b18]">
              FAMILY MEMBERS
            </h2>
            {isOwner ? (
              <button
                type="button"
                onClick={openAdd}
                className="pixel-btn-primary min-h-[36px] px-3 font-pixel-display text-[9px] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
              >
                + ADD MEMBER
              </button>
            ) : null}
          </div>

          {members.length === 0 ? (
            <div className="bg-[#f6f2e8] pixel-box p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <p className="font-pixel-body text-xl leading-snug text-[#575045]">
                {isOwner
                  ? 'No family members yet. Add someone to create their room and 3D avatar.'
                  : 'No family members yet.'}
              </p>
              {isOwner ? (
                <button
                  type="button"
                  onClick={openAdd}
                  className="pixel-btn-primary min-h-[40px] px-4 font-pixel-display text-[9px] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  + ADD MEMBER
                </button>
              ) : null}
            </div>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {members.map((member) => {
                const daysSince = getDaysSinceCall(member.lastCalledAt);
                const overdue = isCallOverdue(member.lastCalledAt);
                const isSelf = member.id === claimedMemberId;
                const badgeClass =
                  daysSince === 0
                    ? 'bg-[#3e7c67] text-[#f6f2e8]'
                    : overdue
                      ? 'bg-[#b93524] text-[#f6f2e8]'
                      : 'bg-[#d5cdba] text-[#1d1b18]';

                return (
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
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <span className="font-pixel-display text-xs sm:text-sm text-[#1d1b18] truncate">
                            {member.name}
                          </span>
                          {!isSelf ? (
                            <span
                              className={`border border-[#1d1b18] px-1.5 py-0.5 font-pixel-display text-[7px] leading-none whitespace-nowrap shrink-0 ${badgeClass}`}
                            >
                              {formatCallBadge(member.lastCalledAt)}
                            </span>
                          ) : null}
                        </div>
                        <span className="font-pixel-body text-xl leading-none text-[#575045] truncate">
                          {member.relation}
                        </span>
                      </div>
                    </div>

                    <PixelChevronRightIcon className="w-4 h-4 text-[#1d1b18] shrink-0" />
                  </button>
                  {isOwner || member.id === claimedMemberId ? (
                    <button
                      type="button"
                      onClick={() => openEdit(member)}
                      aria-label={`Edit ${member.name}`}
                      className="pixel-btn-surface min-h-[64px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer shrink-0"
                    >
                      EDIT
                    </button>
                  ) : null}
                </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 pb-1">
            <h2 className="font-pixel-display text-[11px] sm:text-xs text-[#1d1b18]">
              FAMILY PETS ({pets.length}/{MAX_HOUSE_PETS})
            </h2>
            {canAddPet ? (
              <button
                type="button"
                onClick={openAddPet}
                className="pixel-btn-primary min-h-[36px] px-3 font-pixel-display text-[9px] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
              >
                + ADD PET
              </button>
            ) : (
              <span className="bg-[#d5cdba] border-2 border-[#1d1b18] min-h-[36px] px-3 flex items-center font-pixel-display text-[8px] text-[#575045] whitespace-nowrap">
                MAX {MAX_HOUSE_PETS}
              </span>
            )}
          </div>

          {pets.length === 0 ? (
            <div className="bg-[#f6f2e8] pixel-box p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <p className="font-pixel-body text-xl leading-snug text-[#575045]">
                No family pets yet. The Living Room shows the default dog until you add up to 3 pets.
              </p>
              <button
                type="button"
                onClick={openAddPet}
                className="pixel-btn-primary min-h-[40px] px-4 font-pixel-display text-[9px] whitespace-nowrap shrink-0 cursor-pointer"
              >
                + ADD PET
              </button>
            </div>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {pets.map((pet) => {
                const badge = (
                  pet.species === 'cat' ? CAT_COAT_BADGE_COLORS : DOG_COAT_BADGE_COLORS
                )[pet.look.coat];
                const speciesLabel = pet.species === 'cat' ? 'Cat' : 'Dog';
                const sizeLabel =
                  pet.look.size.charAt(0).toUpperCase() + pet.look.size.slice(1);
                return (
                  <li key={pet.id} className="flex items-stretch gap-2">
                    <button
                      type="button"
                      onClick={() => (onOpenLivingRoom ? onOpenLivingRoom() : openEditPet(pet))}
                      className="pixel-btn-surface flex-1 min-w-0 min-h-[64px] px-3.5 py-3 flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-11 h-11 border-2 border-[#1d1b18] flex items-center justify-center shrink-0 font-pixel-display text-[8px] uppercase"
                          style={{ backgroundColor: badge.bg, color: badge.text }}
                          aria-hidden="true"
                        >
                          {pet.species === 'cat' ? 'CAT' : 'DOG'}
                        </div>

                        <div className="flex flex-col gap-0.5 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-pixel-display text-xs sm:text-sm text-[#1d1b18] truncate">
                              {pet.name}
                            </span>
                            <span className="bg-[#f4b41b] border border-[#1d1b18] px-1.5 py-0.5 font-pixel-display text-[7px] text-[#1d1b18] shrink-0">
                              LIVING ROOM
                            </span>
                          </div>
                          <span className="font-pixel-body text-xl leading-none text-[#575045] truncate">
                            {speciesLabel} · {badge.label} · {sizeLabel}
                          </span>
                        </div>
                      </div>

                      <PixelChevronRightIcon className="w-4 h-4 text-[#1d1b18] shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditPet(pet)}
                      aria-label={`Edit ${pet.name}`}
                      className="pixel-btn-surface min-h-[64px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer shrink-0"
                    >
                      EDIT
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {modalOpen ? (
        <FamilyMemberModal
          initialMember={editingMember}
          showPhoneField={showPhoneField}
          onSave={onSaveMember}
          onDelete={isOwner ? onDeleteMember : undefined}
          onClose={() => setModalOpen(false)}
        />
      ) : null}

      {petModalOpen ? (
        <FamilyPetModal
          initialPet={editingPet}
          onSave={onSavePet}
          onDelete={onDeletePet}
          onClose={() => setPetModalOpen(false)}
        />
      ) : null}
    </div>
  );
};
