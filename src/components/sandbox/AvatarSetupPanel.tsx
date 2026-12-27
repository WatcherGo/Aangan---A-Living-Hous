import React, { useState } from 'react';
import { DEFAULT_HUMAN_TRAITS, HumanAppearanceTraits } from '../../types/family';
import {
  AVATAR_STEP_TITLES,
  AvatarTraitStepBody,
  TOTAL_AVATAR_STEPS,
} from './AvatarTraitControls';

interface AvatarSetupPanelProps {
  memberName: string;
  initialTraits?: HumanAppearanceTraits | null;
  onChangePreview: (traits: HumanAppearanceTraits) => void;
  onSave: (traits: HumanAppearanceTraits) => Promise<void> | void;
  onDelete?: () => Promise<void> | void;
  onClose: () => void;
}

export const AvatarSetupPanel: React.FC<AvatarSetupPanelProps> = ({
  memberName,
  initialTraits,
  onChangePreview,
  onSave,
  onDelete,
  onClose,
}) => {
  const [editing, setEditing] = useState<boolean>(!initialTraits);
  const [step, setStep] = useState<number>(1);
  const [draft, setDraft] = useState<HumanAppearanceTraits>(() => ({
    ...(initialTraits ?? DEFAULT_HUMAN_TRAITS),
  }));
  const [busy, setBusy] = useState(false);

  const patch = (nextPatch: Partial<HumanAppearanceTraits>) => {
    const next = { ...draft, ...nextPatch };
    setDraft(next);
    onChangePreview(next);
  };

  const handleStartEdit = () => {
    const base = { ...(initialTraits ?? DEFAULT_HUMAN_TRAITS) };
    setDraft(base);
    onChangePreview(base);
    setStep(1);
    setEditing(true);
  };

  const handleSave = async () => {
    setBusy(true);
    try {
      await onSave(draft);
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!onDelete) return;
    setBusy(true);
    try {
      await onDelete();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="absolute inset-x-0 bottom-0 z-30 flex justify-center pointer-events-none">
      <div className="pointer-events-auto w-full max-w-md max-h-[40dvh] bg-[#f6f2e8] border-t-2 sm:border-x-2 border-[#1d1b18] flex flex-col overflow-hidden shadow-[0_-4px_0_rgba(29,27,24,0.16)]">
        {/* Pinned Sheet Header */}
        <div className="shrink-0 px-3 pt-1.5 pb-2 border-b border-[#1d1b18]/20 flex flex-col gap-1.5 bg-[#f6f2e8]">
          <div className="w-8 h-1 bg-[#1d1b18]/25 mx-auto" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-pixel-display text-[10px] text-[#1d1b18] uppercase truncate">
              {memberName} AVATAR
            </h2>
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              aria-label="Close avatar creator"
              className="bg-white border-2 border-[#1d1b18] px-2 py-0.5 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer shrink-0"
            >
              X
            </button>
          </div>

          {editing || !initialTraits ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="font-pixel-display text-[8px] text-[#1d1b18] uppercase">
                  {step}. {AVATAR_STEP_TITLES[step - 1]}
                </span>
                <span className="font-pixel-display text-[8px] text-[#575045]">
                  STEP {step} / {TOTAL_AVATAR_STEPS}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {Array.from({ length: TOTAL_AVATAR_STEPS }, (_, idx) => (
                  <div
                    key={idx}
                    className={`h-1.5 border border-[#1d1b18] ${
                      idx + 1 <= step ? 'bg-[#f4b41b]' : 'bg-white'
                    }`}
                  />
                ))}
              </div>
            </>
          ) : null}
        </div>

        {/* Scrollable Sheet Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-2 flex flex-col gap-2">
          {!editing && initialTraits ? (
            <p className="font-pixel-body text-xl leading-tight text-[#575045] uppercase">
              {initialTraits.gender} · {initialTraits.height} · {initialTraits.faceShape} face ·{' '}
              {initialTraits.outfitStyle}
            </p>
          ) : (
            <AvatarTraitStepBody
              step={step}
              draft={draft}
              autoAdjustHairOnGenderChange={!initialTraits}
              onPatch={patch}
            />
          )}
        </div>

        {/* Pinned Bottom Action Bar */}
        <div className="shrink-0 px-3 pt-2 pb-[max(10px,env(safe-area-inset-bottom))] border-t border-[#1d1b18]/20 bg-[#f6f2e8]">
          {!editing && initialTraits ? (
            <div className="flex items-center gap-2">
              {onDelete ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDelete}
                  className="bg-[#b93524] text-white border-2 border-[#1d1b18] min-h-[38px] px-3 font-pixel-display text-[8px] disabled:opacity-60 cursor-pointer"
                >
                  DELETE
                </button>
              ) : null}
              <button
                type="button"
                disabled={busy}
                onClick={handleStartEdit}
                className="pixel-btn-primary flex-1 min-h-[38px] font-pixel-display text-[9px] disabled:opacity-60 cursor-pointer"
              >
                EDIT
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (step > 1) {
                    setStep((s) => s - 1);
                  } else if (initialTraits) {
                    onChangePreview(initialTraits);
                    setEditing(false);
                  } else {
                    onClose();
                  }
                }}
                className="pixel-btn-surface min-h-[38px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] disabled:opacity-60 cursor-pointer"
              >
                BACK
              </button>

              {step < TOTAL_AVATAR_STEPS ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setStep((s) => s + 1)}
                  className="pixel-btn-primary flex-1 min-h-[38px] font-pixel-display text-[9px] disabled:opacity-60 cursor-pointer"
                >
                  NEXT
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSave}
                  className="pixel-btn-primary flex-1 min-h-[38px] font-pixel-display text-[9px] disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'SAVING...' : 'SAVE'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
