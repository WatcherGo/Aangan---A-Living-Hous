import React, { useState } from 'react';
import { ROOM_THEME_PRESETS } from '../../services/familyMembersStorage';
import {
  FamilyMember,
  parseE164PhoneInput,
  SARVAM_LANGUAGES,
  SarvamLanguageCode,
} from '../../types/family';

interface FamilyMemberModalProps {
  initialMember?: FamilyMember | null;
  showPhoneField?: boolean;
  focusPhone?: boolean;
  onSave: (member: FamilyMember, isNew: boolean) => Promise<void> | void;
  onDelete?: (memberId: string) => Promise<void> | void;
  onClose: () => void;
}

const RELATION_PRESETS = [
  'Mother',
  'Father',
  'Brother',
  'Sister',
  'Grandmother',
  'Grandfather',
  'Partner',
  'Child',
];

function createMemberId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${slug || 'member'}-${suffix}`;
}

export const FamilyMemberModal: React.FC<FamilyMemberModalProps> = ({
  initialMember,
  showPhoneField = true,
  focusPhone = false,
  onSave,
  onDelete,
  onClose,
}) => {
  const isNew = !initialMember;
  const [name, setName] = useState(initialMember?.name ?? '');
  const [relation, setRelation] = useState(initialMember?.relation ?? '');
  const [phoneInput, setPhoneInput] = useState(initialMember?.phoneNumber ?? '');
  const [languageCode, setLanguageCode] = useState<SarvamLanguageCode>(
    initialMember?.defaultLanguageCode ?? 'en-IN',
  );
  const [voiceSpeaker, setVoiceSpeaker] = useState<'priya' | 'shubh'>(
    initialMember?.voiceSpeaker ?? 'priya',
  );
  const [themeId, setThemeId] = useState<string>(() => {
    const matched = ROOM_THEME_PRESETS.find(
      (p) => p.badgeColor.toUpperCase() === initialMember?.badgeColor.toUpperCase(),
    );
    return matched?.id ?? ROOM_THEME_PRESETS[0].id;
  });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedTheme =
    ROOM_THEME_PRESETS.find((p) => p.id === themeId) ?? ROOM_THEME_PRESETS[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanRelation = relation.trim();
    if (!cleanName) {
      setErrorMsg('Enter a name.');
      return;
    }
    if (!cleanRelation) {
      setErrorMsg('Enter a relation.');
      return;
    }
    let phoneNumberPatch: { phoneNumber: string } | Record<string, never> = {};
    if (showPhoneField) {
      const parsedPhone = parseE164PhoneInput(phoneInput);
      if (!parsedPhone.ok) {
        setErrorMsg(parsedPhone.error);
        return;
      }
      // Explicitly send '' when emptied so Convex clears a previously saved number.
      phoneNumberPatch = { phoneNumber: parsedPhone.value };
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const member: FamilyMember = {
        id: initialMember?.id ?? createMemberId(cleanName),
        name: cleanName.slice(0, 32),
        relation: cleanRelation.slice(0, 32),
        badgeColor: selectedTheme.badgeColor,
        kind: 'human',
        defaultLanguageCode: languageCode,
        voiceSpeaker,
        roomColors: selectedTheme.roomColors,
        ...phoneNumberPatch,
      };
      await onSave(member, isNew);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save member.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!initialMember || !onDelete) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await onDelete(initialMember.id);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove member.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1d1b18]/60 flex flex-col items-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={isNew ? 'Add family member' : 'Edit family member'}
    >
      <form
        onSubmit={handleSubmit}
        onFocusCapture={(e) => {
          const target = e.target as HTMLElement | null;
          if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
            requestAnimationFrame(() => target.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
          }
        }}
        className="w-full max-w-sm bg-[#f6f2e8] border-2 border-[#1d1b18] p-3.5 sm:p-4 flex flex-col gap-3 shadow-[5px_5px_0_#1d1b18] my-auto max-h-[min(88dvh,calc(var(--app-vvh,100dvh)-16px))] overflow-y-auto overscroll-contain"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-pixel-display text-[11px] text-[#1d1b18] uppercase">
            {isNew ? 'ADD FAMILY MEMBER' : 'EDIT MEMBER'}
          </h2>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="bg-white border-2 border-[#1d1b18] px-2 py-0.5 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer"
          >
            X
          </button>
        </div>

        {errorMsg ? (
          <div className="bg-[#f9e1dc] border-2 border-[#b93524] px-2.5 py-1.5 font-pixel-body text-lg leading-tight text-[#7a1e13]">
            {errorMsg}
          </div>
        ) : null}

        <label className="flex flex-col gap-1">
          <span className="font-pixel-display text-[8px] text-[#575045] uppercase">NAME</span>
          <input
            type="text"
            value={name}
            maxLength={32}
            placeholder="e.g. Amma, Rohan"
            onChange={(e) => setName(e.target.value)}
            className="bg-white border-2 border-[#1d1b18] px-2.5 py-2 font-pixel-body text-xl text-[#1d1b18] focus:outline-none"
          />
        </label>

        <div className="flex flex-col gap-1.5">
          <label className="flex flex-col gap-1">
            <span className="font-pixel-display text-[8px] text-[#575045] uppercase">
              RELATION
            </span>
            <input
              type="text"
              value={relation}
              maxLength={32}
              placeholder="e.g. Mother, Brother"
              onChange={(e) => setRelation(e.target.value)}
              className="bg-white border-2 border-[#1d1b18] px-2.5 py-2 font-pixel-body text-xl text-[#1d1b18] focus:outline-none"
            />
          </label>
          <div className="flex flex-wrap gap-1">
            {RELATION_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setRelation(preset)}
                className={`px-2 py-0.5 border-2 border-[#1d1b18] font-pixel-display text-[7px] uppercase cursor-pointer ${
                  relation.toLowerCase() === preset.toLowerCase()
                    ? 'bg-[#1d1b18] text-[#f6f2e8]'
                    : 'bg-white text-[#1d1b18]'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {showPhoneField ? (
          <label className="flex flex-col gap-1">
            <span className="font-pixel-display text-[8px] text-[#575045] uppercase">
              PHONE (OPTIONAL)
            </span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              autoFocus={focusPhone}
              value={phoneInput}
              maxLength={24}
              placeholder="+919876543210"
              onChange={(e) => setPhoneInput(e.target.value)}
              className="bg-white border-2 border-[#1d1b18] px-2.5 py-2 font-pixel-body text-xl text-[#1d1b18] focus:outline-none"
            />
            <span className="font-pixel-body text-base leading-tight text-[#575045]">
              With country code. Leave blank to clear.
            </span>
          </label>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="font-pixel-display text-[8px] text-[#575045] uppercase">
              LANGUAGE
            </span>
            <select
              value={languageCode}
              onChange={(e) => setLanguageCode(e.target.value as SarvamLanguageCode)}
              className="bg-white border-2 border-[#1d1b18] px-2 py-2 font-pixel-body text-lg text-[#1d1b18]"
            >
              {SARVAM_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-1">
            <span className="font-pixel-display text-[8px] text-[#575045] uppercase">VOICE</span>
            <div className="grid grid-cols-2 gap-1 flex-1">
              {(['priya', 'shubh'] as const).map((speaker) => (
                <button
                  key={speaker}
                  type="button"
                  onClick={() => setVoiceSpeaker(speaker)}
                  className={`border-2 border-[#1d1b18] font-pixel-display text-[8px] uppercase cursor-pointer ${
                    voiceSpeaker === speaker
                      ? 'bg-[#1d1b18] text-[#f6f2e8]'
                      : 'bg-white text-[#1d1b18]'
                  }`}
                >
                  {speaker === 'priya' ? 'F' : 'M'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="font-pixel-display text-[8px] text-[#575045] uppercase">
            ROOM COLOR
          </span>
          <div className="flex flex-wrap gap-2">
            {ROOM_THEME_PRESETS.map((preset) => {
              const active = themeId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setThemeId(preset.id)}
                  className={`px-2 py-1 border-2 flex items-center gap-1.5 cursor-pointer ${
                    active
                      ? 'border-[#1d1b18] bg-[#1d1b18] text-[#f6f2e8]'
                      : 'border-[#575045] bg-white text-[#1d1b18]'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 border border-[#1d1b18] shrink-0"
                    style={{ backgroundColor: preset.badgeColor }}
                  />
                  <span className="font-pixel-display text-[7px] uppercase">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          {!isNew && onDelete ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleDelete}
              className={`border-2 border-[#1d1b18] min-h-[38px] px-2.5 font-pixel-display text-[8px] cursor-pointer disabled:opacity-60 ${
                confirmDelete ? 'bg-[#7a1e13] text-white' : 'bg-[#b93524] text-white'
              }`}
            >
              {confirmDelete ? 'CONFIRM?' : 'REMOVE'}
            </button>
          ) : null}
          <button
            type="submit"
            disabled={busy}
            className="pixel-btn-primary flex-1 min-h-[38px] font-pixel-display text-[9px] disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'SAVING...' : isNew ? 'CREATE & OPEN' : 'SAVE MEMBER'}
          </button>
        </div>
      </form>
    </div>
  );
};
