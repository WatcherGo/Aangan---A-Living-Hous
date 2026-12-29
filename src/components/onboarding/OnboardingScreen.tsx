import React, { lazy, Suspense, useState } from 'react';
import { ConvexError } from 'convex/values';
import { useI18n } from '../../i18n/I18nContext';
import { ROOM_THEME_PRESETS } from '../../services/familyMembersStorage';
import {
  DEFAULT_HUMAN_TRAITS,
  DRESS_COLORS,
  FamilyMember,
  HumanAppearanceTraits,
  SARVAM_LANGUAGES,
  SarvamLanguageCode,
} from '../../types/family';
import {
  AVATAR_STEP_TITLE_KEYS,
  AvatarTraitStepBody,
  TOTAL_AVATAR_STEPS,
} from '../sandbox/AvatarTraitControls';
const AvatarPreviewCanvas = lazy(() =>
  import('./AvatarPreviewCanvas').then((m) => ({ default: m.AvatarPreviewCanvas })),
);

export interface CreatedOnboardingMember {
  member: FamilyMember;
  traits: HumanAppearanceTraits;
}

interface OnboardingScreenProps {
  onComplete: (entries: CreatedOnboardingMember[]) => Promise<void> | void;
  onSkip?: () => Promise<void> | void;
  singleMember?: boolean;
  initialMember?: FamilyMember | null;
  initialTraits?: HumanAppearanceTraits | null;
  existingMemberIds?: string[];
  headerSubtitle?: string;
  submitLabel?: string;
  onBack?: () => void;
}

const MAX_MEMBERS = 4;
const TOTAL_ONBOARDING_STEPS = TOTAL_AVATAR_STEPS + 1;

function createMemberId(name: string, existingIds: Set<string>): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  const base = slug || 'member';
  let candidate = `${base}-${Math.random().toString(36).slice(2, 7)}`;
  while (existingIds.has(candidate) || candidate === 'living-room' || candidate === 'pet') {
    candidate = `${base}-${Math.random().toString(36).slice(2, 7)}`;
  }
  return candidate;
}

function getStarterTraitsForIndex(index: number): HumanAppearanceTraits {
  const isMan = index % 2 === 1;
  return {
    ...DEFAULT_HUMAN_TRAITS,
    gender: isMan ? 'man' : 'woman',
    hairStyle: isMan ? 'short' : 'long',
    outfitStyle: isMan ? 'kurta' : 'saree',
    dressColor: DRESS_COLORS[index % DRESS_COLORS.length],
  };
}

function getLanguageLabel(code: SarvamLanguageCode): string {
  return SARVAM_LANGUAGES.find((item) => item.code === code)?.label ?? 'Hindi';
}

function getOnboardingErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ConvexError && typeof err.data === 'string') {
    return err.data;
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  onComplete,
  onSkip,
  singleMember = false,
  initialMember = null,
  initialTraits = null,
  existingMemberIds,
  headerSubtitle,
  submitLabel,
  onBack,
}) => {
  const { language: uiLanguage, t } = useI18n();
  const [created, setCreated] = useState<CreatedOnboardingMember[]>([]);
  const [mode, setMode] = useState<'editing' | 'ready'>('editing');
  const [previewIndex, setPreviewIndex] = useState<number>(0);

  const [step, setStep] = useState<number>(1);
  const [nameDraft, setNameDraft] = useState(() =>
    singleMember ? (initialMember?.name ?? '') : '',
  );
  const [languageDraft, setLanguageDraft] = useState<SarvamLanguageCode>(() =>
    singleMember && initialMember ? initialMember.defaultLanguageCode : uiLanguage,
  );
  const [traitsDraft, setTraitsDraft] = useState<HumanAppearanceTraits>(() => {
    if (singleMember) {
      if (initialTraits) return { ...initialTraits };
      return getStarterTraitsForIndex(existingMemberIds?.length ?? 0);
    }
    return getStarterTraitsForIndex(0);
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activePreviewEntry = created[previewIndex] ?? created[created.length - 1] ?? null;
  const previewTraits = mode === 'ready' && activePreviewEntry ? activePreviewEntry.traits : traitsDraft;
  const previewName =
    mode === 'ready' && activePreviewEntry
      ? activePreviewEntry.member.name
      : nameDraft.trim() ||
        (singleMember ? t('onboarding.you') : t('onboarding.memberFallback', { count: created.length + 1 }));
  const previewLanguage =
    mode === 'ready' && activePreviewEntry
      ? activePreviewEntry.member.defaultLanguageCode
      : languageDraft;

  const stepTitle =
    step === 1
      ? t('onboarding.stepNameLanguage')
      : `${step}. ${t(AVATAR_STEP_TITLE_KEYS[step - 2])}`;

  const patchTraits = (nextPatch: Partial<HumanAppearanceTraits>) => {
    setTraitsDraft((prev) => ({ ...prev, ...nextPatch }));
  };

  const handleNextFromNameStep = () => {
    if (!nameDraft.trim()) {
      setErrorMsg(t('onboarding.err.enterName'));
      return;
    }
    setErrorMsg(null);
    setStep(2);
  };

  const handleSaveCharacter = async () => {
    const cleanName = nameDraft.trim().slice(0, 32);
    if (!cleanName) {
      setStep(1);
      setErrorMsg(t('onboarding.err.enterName'));
      return;
    }

    const memberIndex = singleMember ? (existingMemberIds?.length ?? 0) : created.length;
    const preset = ROOM_THEME_PRESETS[memberIndex % ROOM_THEME_PRESETS.length];
    const existingIds = new Set([
      ...(existingMemberIds ?? []),
      ...created.map((entry) => entry.member.id),
    ]);
    const member: FamilyMember =
      singleMember && initialMember
        ? {
            ...initialMember,
            name: cleanName,
            kind: 'human',
            defaultLanguageCode: languageDraft,
            voiceSpeaker: traitsDraft.gender === 'woman' ? 'priya' : 'shubh',
          }
        : {
            id: createMemberId(cleanName, existingIds),
            name: cleanName,
            relation: 'Family',
            badgeColor: preset.badgeColor,
            kind: 'human',
            defaultLanguageCode: languageDraft,
            voiceSpeaker: traitsDraft.gender === 'woman' ? 'priya' : 'shubh',
            roomColors: preset.roomColors,
          };

    const entry: CreatedOnboardingMember = { member, traits: { ...traitsDraft } };

    if (singleMember) {
      if (busy) return;
      setBusy(true);
      setErrorMsg(null);
      try {
        await onComplete([entry]);
      } catch (err) {
        setErrorMsg(getOnboardingErrorMessage(err, t('onboarding.err.saveCharacter')));
        setBusy(false);
      }
      return;
    }

    const nextCreated = [...created, entry];
    setCreated(nextCreated);
    setPreviewIndex(nextCreated.length - 1);
    setErrorMsg(null);
    setMode('ready');
  };

  const handleAddAnother = () => {
    if (created.length >= MAX_MEMBERS) return;
    setNameDraft('');
    setLanguageDraft(uiLanguage);
    setTraitsDraft(getStarterTraitsForIndex(created.length));
    setStep(1);
    setErrorMsg(null);
    setMode('editing');
  };

  const handleEnterHouse = async () => {
    if (created.length === 0 || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await onComplete(created);
    } catch (err) {
      setErrorMsg(getOnboardingErrorMessage(err, t('onboarding.err.saveFamily')));
      setBusy(false);
    }
  };

  const handleSkipClick = async () => {
    if (!onSkip || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await onSkip();
    } catch (err) {
      setErrorMsg(getOnboardingErrorMessage(err, t('onboarding.err.loadSample')));
      setBusy(false);
    }
  };

  const resolvedSubtitle = singleMember
    ? (headerSubtitle ?? (initialMember ? t('onboarding.setupCharacter') : t('onboarding.createProfile')))
    : mode === 'ready'
      ? t('onboarding.addedCount', { count: created.length, max: MAX_MEMBERS })
      : t('onboarding.memberCount', { current: Math.min(created.length + 1, MAX_MEMBERS), max: MAX_MEMBERS });

  const resolvedSubmitLabel = submitLabel ?? t('common.enterHouse');

  return (
    <div className="w-full h-dvh bg-[#eae4d3] flex flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="shrink-0 bg-[#f6f2e8] border-b-2 border-[#1d1b18] px-3 sm:px-6 min-h-[52px] pt-[env(safe-area-inset-top)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-pixel-display text-xs sm:text-sm tracking-wider text-[#1d1b18] whitespace-nowrap uppercase">
            AANGAN
          </h1>
          <span className="font-pixel-body text-lg text-[#575045] truncate">
            {resolvedSubtitle}
          </span>
        </div>

        {singleMember ? (
          onBack ? (
            <button
              type="button"
              disabled={busy}
              onClick={onBack}
              className="pixel-btn-surface min-h-[38px] px-3 py-1.5 font-pixel-display text-[9px] leading-tight text-[#1d1b18] shrink-0 cursor-pointer disabled:opacity-60"
            >
              {t('common.back')}
            </button>
          ) : null
        ) : onSkip ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleSkipClick}
            className="pixel-btn-surface min-h-[38px] px-3 py-1.5 font-pixel-display text-[9px] leading-tight text-[#1d1b18] shrink-0 cursor-pointer disabled:opacity-60"
          >
            {t('common.skip')}
          </button>
        ) : null}
      </header>

      {/* Character Stage on Top */}
      <section
        aria-label={previewName}
        className="flex-1 min-h-[200px] relative bg-[#d4deb3] border-b-2 border-[#1d1b18] overflow-hidden"
      >
        <Suspense fallback={<div className="w-full h-full bg-[#d4deb3]" />}>
          <AvatarPreviewCanvas traits={previewTraits} memberLabel={previewName} />
        </Suspense>

        <div className="absolute bottom-2.5 left-3 z-10 pointer-events-none bg-[#f6f2e8] border-2 border-[#1d1b18] px-2.5 py-1 max-w-[calc(100%-24px)]">
          <span className="font-pixel-display text-[8px] text-[#1d1b18] uppercase block truncate">
            {previewName} · {getLanguageLabel(previewLanguage)}
          </span>
        </div>
      </section>

      {/* Options Panel Below */}
      <section className="shrink-0 max-h-[52dvh] sm:max-h-[48dvh] bg-[#f6f2e8] flex flex-col overflow-hidden">
        <div className="w-full max-w-xl mx-auto flex-1 min-h-0 flex flex-col">
          {/* Pinned Step Sub-Header */}
          <div className="shrink-0 px-4 pt-3 pb-2 border-b border-[#1d1b18]/20 flex flex-col gap-1.5">
            {mode === 'editing' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-pixel-display text-[9px] sm:text-[10px] text-[#1d1b18] uppercase leading-tight">
                    {stepTitle}
                  </h2>
                  <span className="font-pixel-display text-[8px] text-[#575045] tabular-nums whitespace-nowrap">
                    {t('onboarding.stepCounter', { step, total: TOTAL_ONBOARDING_STEPS })}
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {Array.from({ length: TOTAL_ONBOARDING_STEPS }, (_, idx) => (
                    <div
                      key={idx}
                      className={`h-1.5 border border-[#1d1b18] ${
                        idx + 1 <= step ? 'bg-[#f4b41b]' : 'bg-white'
                      }`}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-pixel-display text-[9px] sm:text-[10px] text-[#1d1b18] uppercase leading-tight">
                  {t('onboarding.characterSaved')}
                </h2>
                <span className="font-pixel-display text-[8px] text-[#575045] tabular-nums whitespace-nowrap">
                  {t('onboarding.readyCount', { count: created.length, max: MAX_MEMBERS })}
                </span>
              </div>
            )}
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3 flex flex-col gap-2.5">
            {errorMsg ? (
              <div
                role="alert"
                className="bg-[#f9e1dc] border-2 border-[#b93524] px-2.5 py-1.5 font-pixel-body text-lg leading-snug text-[#7a1e13]"
              >
                {errorMsg}
              </div>
            ) : null}

            {mode === 'editing' ? (
              step === 1 ? (
                <div className="flex flex-col gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-pixel-display text-[8px] text-[#575045] uppercase">
                      {t('onboarding.nameLabel')}
                    </span>
                    <input
                      type="text"
                      value={nameDraft}
                      maxLength={32}
                      placeholder={t('onboarding.namePlaceholder')}
                      onChange={(e) => {
                        setNameDraft(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleNextFromNameStep();
                        }
                      }}
                      className="min-h-[44px] bg-white border-2 border-[#1d1b18] px-3 font-pixel-body text-xl text-[#1d1b18] placeholder:text-[#6b6356] focus:outline-2 focus:outline-offset-1 focus:outline-[#1d1b18]"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-pixel-display text-[8px] text-[#575045] uppercase">
                      {t('onboarding.languageLabel')}
                    </span>
                    <select
                      value={languageDraft}
                      onChange={(e) => setLanguageDraft(e.target.value as SarvamLanguageCode)}
                      className="min-h-[44px] bg-white border-2 border-[#1d1b18] px-3 font-pixel-body text-xl text-[#1d1b18] cursor-pointer focus:outline-2 focus:outline-offset-1 focus:outline-[#1d1b18]"
                    >
                      {SARVAM_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              ) : (
                <AvatarTraitStepBody
                  step={step - 1}
                  draft={traitsDraft}
                  autoAdjustHairOnGenderChange
                  onPatch={patchTraits}
                />
              )
            ) : (
              <div className="flex flex-col gap-2">
                {created.map((entry, idx) => {
                  const selected = idx === previewIndex;
                  return (
                    <button
                      key={entry.member.id}
                      type="button"
                      onClick={() => setPreviewIndex(idx)}
                      className={`w-full min-h-[52px] px-3 py-2 border-2 border-[#1d1b18] flex items-center justify-between gap-3 text-left cursor-pointer ${
                        selected ? 'bg-[#1d1b18] text-[#f6f2e8]' : 'bg-white text-[#1d1b18]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-8 h-8 border-2 border-[#1d1b18] flex items-center justify-center shrink-0 font-pixel-display text-[10px] text-[#f6f2e8]"
                          style={{ backgroundColor: entry.member.badgeColor }}
                          aria-hidden="true"
                        >
                          {entry.member.name.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="font-pixel-display text-[10px] truncate">
                          {entry.member.name}
                        </span>
                      </div>
                      <span
                        className={`font-pixel-body text-lg shrink-0 ${
                          selected ? 'text-[#d5cdba]' : 'text-[#575045]'
                        }`}
                      >
                        {getLanguageLabel(entry.member.defaultLanguageCode)} ·{' '}
                        {t(`avatar.opt.${entry.traits.outfitStyle}`)}
                      </span>
                    </button>
                  );
                })}
                {created.length >= MAX_MEMBERS ? (
                  <p className="font-pixel-body text-lg text-[#575045] pt-0.5 leading-snug">
                    {t('onboarding.maxMembersNote')}
                  </p>
                ) : null}
              </div>
            )}
          </div>

          {/* Pinned Footer Actions */}
          <div className="shrink-0 px-4 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))] border-t border-[#1d1b18]/20 bg-[#f6f2e8]">
            {mode === 'editing' ? (
              <div className="flex items-center gap-2">
                {step > 1 || created.length > 0 || (singleMember && onBack) ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setErrorMsg(null);
                      if (step > 1) {
                        setStep((s) => s - 1);
                      } else if (singleMember && onBack) {
                        onBack();
                      } else {
                        setMode('ready');
                      }
                    }}
                    className="pixel-btn-surface min-h-[42px] px-4 py-2 border-2 border-[#1d1b18] font-pixel-display text-[9px] leading-tight text-[#1d1b18] cursor-pointer disabled:opacity-60"
                  >
                    {t('common.back')}
                  </button>
                ) : null}

                {step === 1 ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleNextFromNameStep}
                    className="pixel-btn-primary flex-1 min-h-[42px] px-3 py-2 font-pixel-display text-[10px] leading-tight text-center cursor-pointer disabled:opacity-60"
                  >
                    {t('common.next')}
                  </button>
                ) : step < TOTAL_ONBOARDING_STEPS ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setStep((s) => s + 1)}
                    className="pixel-btn-primary flex-1 min-h-[42px] px-3 py-2 font-pixel-display text-[10px] leading-tight text-center cursor-pointer disabled:opacity-60"
                  >
                    {t('common.next')}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      void handleSaveCharacter();
                    }}
                    className="pixel-btn-primary flex-1 min-h-[42px] px-3 py-2 font-pixel-display text-[10px] leading-tight text-center cursor-pointer disabled:opacity-60"
                  >
                    {singleMember
                      ? (busy ? t('common.saving') : resolvedSubmitLabel)
                      : t('onboarding.createCharacter')}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                {created.length < MAX_MEMBERS ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleAddAnother}
                    className="pixel-btn-surface flex-1 min-h-[42px] px-3 py-2 border-2 border-[#1d1b18] font-pixel-display text-[9px] leading-tight text-center text-[#1d1b18] cursor-pointer disabled:opacity-60"
                  >
                    {t('onboarding.addAnother')}
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleEnterHouse}
                  className="pixel-btn-primary flex-1 min-h-[42px] px-3 py-2 font-pixel-display text-[9px] sm:text-[10px] leading-tight text-center cursor-pointer disabled:opacity-60"
                >
                  {busy ? t('common.entering') : t('common.enterHouse')}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
