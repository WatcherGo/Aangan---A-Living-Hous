import React from 'react';
import {
  buildTelHref,
  buildWhatsAppHref,
  FamilyMember,
} from '../../types/family';
import {
  PixelCloseIcon,
  PixelPhoneIcon,
  PixelWhatsAppIcon,
} from '../pixel/PixelIcons';

interface RoomPhoneModalProps {
  isOpen: boolean;
  members: FamilyMember[];
  isOwner: boolean;
  claimedMemberId: string | null;
  isDemo: boolean;
  onAddNumber: (member: FamilyMember) => void;
  onClose: () => void;
}

export const RoomPhoneModal: React.FC<RoomPhoneModalProps> = ({
  isOpen,
  members,
  isOwner,
  claimedMemberId,
  isDemo,
  onAddNumber,
  onClose,
}) => {
  if (!isOpen) return null;

  const stopEvent = (event: React.SyntheticEvent) => {
    event.stopPropagation();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1d1b18]/60 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Family telephone"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      onPointerUp={stopEvent}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        onPointerDown={stopEvent}
        onPointerUp={stopEvent}
        onClick={stopEvent}
        className="w-full sm:max-w-md bg-[#f6f2e8] border-t-2 border-x-2 sm:border-2 border-[#1d1b18] sm:shadow-[5px_5px_0_#1d1b18] max-h-[75dvh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b-2 border-[#1d1b18] bg-[#eae4d3] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <PixelPhoneIcon className="w-4 h-4 text-[#b93524] shrink-0" />
            <h2 className="font-pixel-display text-[11px] text-[#1d1b18] uppercase truncate">
              FAMILY PHONE
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close family phone"
            className="pixel-btn-surface min-h-[34px] min-w-[34px] flex items-center justify-center border-2 border-[#1d1b18] text-[#1d1b18] cursor-pointer shrink-0"
          >
            <PixelCloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 pb-[max(16px,env(safe-area-inset-bottom))] flex flex-col gap-3">
          {isDemo ? (
            <div className="bg-[#eae4d3] border-2 border-[#1d1b18] px-3 py-2.5 font-pixel-body text-lg leading-snug text-[#575045]">
              Calling is available in a signed-in house. Demo mode does not store phone numbers or open call links.
            </div>
          ) : null}

          {members.length === 0 ? (
            <p className="font-pixel-body text-xl text-[#575045] text-center py-4">
              No family members yet.
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {members.map((member) => {
                const telHref = isDemo ? null : buildTelHref(member.phoneNumber);
                const waHref = isDemo ? null : buildWhatsAppHref(member.phoneNumber);
                const canEdit = !isDemo && (isOwner || member.id === claimedMemberId);

                return (
                  <li
                    key={member.id}
                    className="bg-white border-2 border-[#1d1b18] p-3 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 border-2 border-[#1d1b18] flex items-center justify-center shrink-0 font-pixel-display text-xs text-[#f6f2e8]"
                          style={{ backgroundColor: member.badgeColor }}
                          aria-hidden="true"
                        >
                          {member.name.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex flex-col">
                          <span className="font-pixel-display text-[10px] text-[#1d1b18] uppercase truncate">
                            {member.name}
                          </span>
                          <span className="font-pixel-body text-lg leading-none text-[#575045] truncate">
                            {member.relation}
                          </span>
                        </div>
                      </div>

                      {!isDemo && telHref && waHref ? null : isDemo ? null : canEdit ? (
                        <button
                          type="button"
                          onClick={() => onAddNumber(member)}
                          className="pixel-btn-surface min-h-[38px] px-2.5 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] whitespace-nowrap cursor-pointer shrink-0"
                        >
                          Add number
                        </button>
                      ) : (
                        <span className="font-pixel-body text-lg text-[#575045] shrink-0">
                          No number
                        </span>
                      )}
                    </div>

                    {!isDemo && telHref && waHref ? (
                      <div className="flex flex-col gap-1.5">
                        <span className="font-pixel-body text-base leading-none text-[#575045] truncate">
                          {member.phoneNumber}
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          <a
                            href={telHref}
                            className="pixel-btn-primary min-h-[44px] px-2.5 flex items-center justify-center gap-1.5 font-pixel-display text-[9px] text-[#1d1b18] no-underline"
                          >
                            <PixelPhoneIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>CALL</span>
                          </a>
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[44px] px-2.5 bg-[#3e7c67] border-2 border-[#1d1b18] shadow-[inset_-2px_-2px_0_#2b5748,inset_2px_2px_0_#59a087] flex items-center justify-center gap-1.5 font-pixel-display text-[9px] text-[#f6f2e8] no-underline"
                          >
                            <PixelWhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>WHATSAPP</span>
                          </a>
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
