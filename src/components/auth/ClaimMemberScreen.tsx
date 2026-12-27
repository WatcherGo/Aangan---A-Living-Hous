import React, { useState } from 'react';
import { ConvexError } from 'convex/values';
import { LogOut, UserPlus } from 'lucide-react';
import {
  FamilyMember,
  SARVAM_LANGUAGES,
  SarvamLanguageCode,
} from '../../types/family';
import { FamilyMemberModal } from '../family/FamilyMemberModal';

interface ClaimMemberScreenProps {
  houseName: string;
  members: FamilyMember[];
  claimedMemberIds: string[];
  onClaimMember: (memberId: string) => Promise<void>;
  onCreateAndClaimMember: (member: FamilyMember) => Promise<void>;
  onSignOut: () => Promise<void> | void;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ConvexError && typeof err.data === 'string') {
    return err.data;
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

function getLanguageName(code: SarvamLanguageCode): string {
  return SARVAM_LANGUAGES.find((lang) => lang.code === code)?.label ?? code;
}

export const ClaimMemberScreen: React.FC<ClaimMemberScreenProps> = ({
  houseName,
  members,
  claimedMemberIds,
  onClaimMember,
  onCreateAndClaimMember,
  onSignOut,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const claimedSet = new Set(claimedMemberIds);
  const anyUnclaimed = members.some((member) => !claimedSet.has(member.id));
  const isBusy = busyId !== null || signingOut;

  const handleSelectMember = async (memberId: string) => {
    if (isBusy || claimedSet.has(memberId)) return;
    setErrorMsg(null);
    setBusyId(memberId);
    try {
      await onClaimMember(memberId);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Could not claim that family member.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateNewMember = async (member: FamilyMember) => {
    setErrorMsg(null);
    setBusyId('__new__');
    try {
      await onCreateAndClaimMember(member);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Could not create and claim member.'));
      throw err;
    } finally {
      setBusyId(null);
    }
  };

  const handleSignOutClick = async () => {
    if (isBusy) return;
    setSigningOut(true);
    try {
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="w-full h-dvh bg-[#eae4d3] flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-[460px] bg-[#f6f2e8] pixel-box p-5 flex flex-col gap-4 my-auto">
        <div className="border-b-2 border-[#1d1b18] pb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-pixel-display text-xs text-[#1d1b18]">WHO ARE YOU?</h1>
            <p className="font-pixel-body text-xl text-[#575045] leading-tight mt-1 truncate">
              Pick your profile in {houseName}
            </p>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={handleSignOutClick}
            aria-label="Sign out"
            className="pixel-btn-surface min-h-[40px] px-2.5 flex items-center gap-1.5 font-pixel-display text-[8px] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{signingOut ? 'OUT...' : 'SIGN OUT'}</span>
          </button>
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="bg-[#fbe8e5] border-2 border-[#701c11] px-3 py-2 font-pixel-body text-xl text-[#701c11]"
          >
            {errorMsg}
          </div>
        ) : null}

        <ul className="flex flex-col gap-2.5 max-h-[52dvh] overflow-y-auto pr-0.5">
          {members.map((member) => {
            const isClaimed = claimedSet.has(member.id);
            const isSelecting = busyId === member.id;
            return (
              <li key={member.id}>
                <button
                  type="button"
                  disabled={isClaimed || isBusy}
                  onClick={() => handleSelectMember(member.id)}
                  className={`w-full min-h-[60px] px-3.5 py-2.5 border-2 border-[#1d1b18] flex items-center justify-between gap-3 text-left ${
                    isClaimed
                      ? 'bg-[#e1dac8] text-[#6b6356] opacity-75 cursor-not-allowed'
                      : 'pixel-btn-surface cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 border-2 border-[#1d1b18] flex items-center justify-center shrink-0 font-pixel-display text-xs text-[#f6f2e8]"
                      style={{ backgroundColor: member.badgeColor }}
                      aria-hidden="true"
                    >
                      {member.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-pixel-display text-[11px] truncate">
                        {member.name}
                      </span>
                      <span className="font-pixel-body text-lg leading-none opacity-80 truncate">
                        {member.relation} · {getLanguageName(member.defaultLanguageCode)}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`font-pixel-display text-[8px] whitespace-nowrap shrink-0 ${
                      isClaimed ? 'text-[#575045]' : 'text-[#1d1b18]'
                    }`}
                  >
                    {isClaimed ? 'CLAIMED' : isSelecting ? 'SAVING...' : 'PICK'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {!anyUnclaimed ? (
          <p className="font-pixel-body text-lg text-[#575045] leading-tight text-center">
            All existing profiles are claimed. Add yourself below to join the house.
          </p>
        ) : null}

        <div className="border-t-2 border-[#d5cdba] pt-3 flex flex-col gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setErrorMsg(null);
              setAddModalOpen(true);
            }}
            className="pixel-btn-primary w-full min-h-[44px] font-pixel-display text-[9px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>ADD MY PROFILE</span>
          </button>
        </div>
      </div>

      {addModalOpen ? (
        <FamilyMemberModal
          initialMember={null}
          onSave={async (member) => {
            await handleCreateNewMember(member);
          }}
          onClose={() => setAddModalOpen(false)}
        />
      ) : null}
    </div>
  );
};
