import React, { lazy, Suspense, useState } from 'react';
import { ConvexError } from 'convex/values';
import { LogOut, UserPlus } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { suggestTraitsForMember } from '../../services/familyMembersStorage';
import {
  FamilyMember,
  HumanAppearanceTraits,
  SARVAM_LANGUAGES,
  SarvamLanguageCode,
} from '../../types/family';
const AvatarPreviewCanvas = lazy(() =>
  import('../onboarding/AvatarPreviewCanvas').then((m) => ({
    default: m.AvatarPreviewCanvas,
  })),
);
import { OnboardingScreen } from '../onboarding/OnboardingScreen';

type ClaimView = 'pick' | 'preview' | 'customize' | 'new';

interface ClaimMemberScreenProps {
  houseName: string;
  members: FamilyMember[];
  avatars: Record<string, HumanAppearanceTraits>;
  claimedMemberIds: string[];
  onClaimMember: (memberId: string) => Promise<void>;
  onSaveAndClaimMember: (
    member: FamilyMember,
    traits: HumanAppearanceTraits,
  ) => Promise<void>;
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
  avatars,
  claimedMemberIds,
  onClaimMember,
  onSaveAndClaimMember,
  onSignOut,
}) => {
  const { t } = useI18n();
  const [view, setView] = useState<ClaimView>('pick');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const claimedSet = new Set(claimedMemberIds);
  const unclaimedMembers = members.filter((member) => !claimedSet.has(member.id));
  const selectedMember = selectedMemberId
    ? (members.find((member) => member.id === selectedMemberId) ?? null)
    : null;
  const selectedAvatar = selectedMember ? (avatars[selectedMember.id] ?? null) : null;
  const existingMemberIds = members.map((member) => member.id);
  const isBusy = claiming || signingOut;

  const resetToPick = () => {
    setErrorMsg(null);
    setSelectedMemberId(null);
    setView('pick');
  };

  const handlePickMember = (member: FamilyMember) => {
    if (isBusy) return;
    setErrorMsg(null);
    setSelectedMemberId(member.id);
    setView(avatars[member.id] ? 'preview' : 'customize');
  };

  const handleConfirmClaim = async () => {
    if (!selectedMember || isBusy) return;
    setErrorMsg(null);
    setClaiming(true);
    try {
      await onClaimMember(selectedMember.id);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, t('claim.err.claimFailed')));
      setClaiming(false);
    }
  };

  const handleSignOutClick = async () => {
    if (isBusy) return;
    setErrorMsg(null);
    setSigningOut(true);
    try {
      await onSignOut();
    } catch {
      setErrorMsg(t('auth.err.signOutFailed'));
    } finally {
      setSigningOut(false);
    }
  };

  if (view === 'new') {
    return (
      <OnboardingScreen
        key="join-new"
        singleMember
        existingMemberIds={existingMemberIds}
        headerSubtitle={t('claim.joinHouse', { houseName })}
        submitLabel={t('common.enterHouse')}
        onBack={resetToPick}
        onComplete={async ([entry]) => {
          if (!entry) return;
          await onSaveAndClaimMember(entry.member, entry.traits);
        }}
      />
    );
  }

  if (view === 'customize' && selectedMember) {
    const prefillTraits = selectedAvatar ?? suggestTraitsForMember(selectedMember);
    return (
      <OnboardingScreen
        key={`join-member-${selectedMember.id}-${selectedAvatar ? 'edit' : 'setup'}`}
        singleMember
        initialMember={selectedMember}
        initialTraits={prefillTraits}
        existingMemberIds={existingMemberIds}
        headerSubtitle={
          selectedAvatar
            ? t('claim.editMember', { name: selectedMember.name })
            : t('claim.setupMember', { name: selectedMember.name })
        }
        submitLabel={t('common.enterHouse')}
        onBack={selectedAvatar ? () => setView('preview') : resetToPick}
        onComplete={async ([entry]) => {
          if (!entry) return;
          await onSaveAndClaimMember(entry.member, entry.traits);
        }}
      />
    );
  }

  if (view === 'preview' && selectedMember && selectedAvatar) {
    return (
      <div className="w-full h-dvh bg-[#eae4d3] flex flex-col overflow-hidden">
        <header className="shrink-0 bg-[#f6f2e8] border-b-2 border-[#1d1b18] px-3 sm:px-6 min-h-[52px] pt-[env(safe-area-inset-top)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="font-pixel-display text-xs sm:text-sm tracking-wider text-[#1d1b18] whitespace-nowrap uppercase">
              AANGAN
            </h1>
            <span className="font-pixel-body text-lg text-[#575045] truncate">
              {selectedMember.name}
            </span>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={resetToPick}
            className="pixel-btn-surface min-h-[38px] px-3 py-1.5 font-pixel-display text-[9px] leading-tight text-[#1d1b18] shrink-0 cursor-pointer disabled:opacity-60"
          >
            {t('common.back')}
          </button>
        </header>

        <section
          aria-label={selectedMember.name}
          className="flex-1 min-h-[200px] relative bg-[#d4deb3] border-b-2 border-[#1d1b18] overflow-hidden"
        >
          <Suspense fallback={<div className="w-full h-full bg-[#d4deb3]" />}>
            <AvatarPreviewCanvas traits={selectedAvatar} memberLabel={selectedMember.name} />
          </Suspense>

          <div className="absolute bottom-2.5 left-3 z-10 pointer-events-none bg-[#f6f2e8] border-2 border-[#1d1b18] px-2.5 py-1 max-w-[calc(100%-24px)]">
            <span className="font-pixel-display text-[8px] text-[#1d1b18] uppercase block truncate">
              {selectedMember.name} · {getLanguageName(selectedMember.defaultLanguageCode)}
            </span>
          </div>
        </section>

        <section className="shrink-0 bg-[#f6f2e8] px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))]">
          <div className="w-full max-w-xl mx-auto flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="font-pixel-display text-[10px] sm:text-xs text-[#1d1b18] uppercase">
                {t('claim.isThisYou')}
              </h2>
              <p className="font-pixel-body text-xl text-[#575045] leading-snug">
                {selectedMember.name} · {selectedMember.relation} ·{' '}
                {getLanguageName(selectedMember.defaultLanguageCode)}
              </p>
            </div>

            {errorMsg ? (
              <div
                role="alert"
                className="bg-[#f9e1dc] border-2 border-[#b93524] px-3 py-2 font-pixel-body text-lg leading-snug text-[#7a1e13]"
              >
                {errorMsg}
              </div>
            ) : null}

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setErrorMsg(null);
                  setView('customize');
                }}
                className="pixel-btn-surface sm:flex-1 min-h-[44px] px-4 py-2 font-pixel-display text-[9px] leading-tight text-center text-[#1d1b18] cursor-pointer disabled:opacity-60"
              >
                {t('claim.editMyCharacter')}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  void handleConfirmClaim();
                }}
                className="pixel-btn-primary sm:flex-1 min-h-[44px] px-4 py-2 font-pixel-display text-[10px] leading-tight text-center cursor-pointer disabled:opacity-60"
              >
                {claiming ? t('common.entering') : t('common.enterHouse')}
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="w-full h-dvh bg-[#eae4d3] flex flex-col overflow-hidden">
      <header className="shrink-0 bg-[#f6f2e8] border-b-2 border-[#1d1b18] px-3 sm:px-6 min-h-[52px] pt-[env(safe-area-inset-top)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-pixel-display text-xs sm:text-sm tracking-wider text-[#1d1b18] whitespace-nowrap uppercase">
            AANGAN
          </h1>
          <span className="font-pixel-body text-lg text-[#575045] truncate">
            {houseName}
          </span>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={handleSignOutClick}
          aria-label={t('common.signOut')}
          className="pixel-btn-surface min-h-[38px] px-2.5 py-1.5 flex items-center gap-1.5 font-pixel-display text-[8px] leading-tight shrink-0 cursor-pointer disabled:opacity-60"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span>{signingOut ? t('common.signingOut') : t('common.signOut')}</span>
        </button>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto p-4 flex items-center justify-center">
        <div className="w-full max-w-[460px] bg-[#f6f2e8] pixel-box p-5 flex flex-col gap-4 my-auto">
          <div className="border-b-2 border-[#1d1b18] pb-3">
            <h2 className="font-pixel-display text-xs text-[#1d1b18]">{t('claim.title')}</h2>
            <p className="font-pixel-body text-xl text-[#575045] leading-snug mt-1">
              {unclaimedMembers.length > 0
                ? t('claim.subtitleUnclaimed', { houseName })
                : t('claim.subtitleNone', { houseName })}
            </p>
          </div>

          {errorMsg ? (
            <div
              role="alert"
              className="bg-[#f9e1dc] border-2 border-[#b93524] px-3 py-2 font-pixel-body text-lg leading-snug text-[#7a1e13]"
            >
              {errorMsg}
            </div>
          ) : null}

          {unclaimedMembers.length > 0 ? (
            <ul className="flex flex-col gap-2.5 max-h-[50dvh] overflow-y-auto pr-0.5">
              {unclaimedMembers.map((member) => {
                const hasCharacter = Boolean(avatars[member.id]);
                return (
                  <li key={member.id}>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handlePickMember(member)}
                      className="pixel-btn-surface w-full min-h-[62px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer disabled:opacity-60"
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
                          <span className="font-pixel-display text-[11px] truncate text-[#1d1b18]">
                            {member.name}
                          </span>
                          <span className="font-pixel-body text-lg leading-tight text-[#575045] truncate">
                            {member.relation} · {getLanguageName(member.defaultLanguageCode)}
                          </span>
                        </div>
                      </div>

                      <span className="font-pixel-display text-[8px] leading-tight text-right shrink-0 text-[#1d1b18] max-w-[90px]">
                        {hasCharacter ? t('claim.pick') : t('claim.setUp')}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}

          <div className={unclaimedMembers.length > 0 ? 'border-t-2 border-[#d5cdba] pt-3' : ''}>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setErrorMsg(null);
                setSelectedMemberId(null);
                setView('new');
              }}
              className="pixel-btn-primary w-full min-h-[46px] px-3 py-2 font-pixel-display text-[10px] leading-tight flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span>{t('claim.imNew')}</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
