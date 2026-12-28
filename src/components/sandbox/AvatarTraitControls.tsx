import React from 'react';
import { I18nKey, useI18n } from '../../i18n/I18nContext';
import {
  DRESS_COLORS,
  FACE_SHAPES,
  GENDERS,
  HAIR_COLORS,
  HAIR_STYLES,
  HEIGHT_STYLES,
  HumanAppearanceTraits,
  MAN_OUTFIT_STYLES,
  SKIN_TONES,
  WOMAN_OUTFIT_STYLES,
} from '../../types/family';

export const TOTAL_AVATAR_STEPS = 5;

export const AVATAR_STEP_TITLES = [
  'WHO',
  'HEIGHT',
  'FACE SHAPE',
  'HAIR & SKIN',
  'DRESS',
] as const;

export const AVATAR_STEP_TITLE_KEYS: readonly I18nKey[] = [
  'avatar.step.who',
  'avatar.step.height',
  'avatar.step.faceShape',
  'avatar.step.hairSkin',
  'avatar.step.dress',
];

export function applyAvatarGenderSelection(
  draft: HumanAppearanceTraits,
  gender: HumanAppearanceTraits['gender'],
  autoAdjustHair = true,
): Partial<HumanAppearanceTraits> {
  const allowedOutfits: readonly string[] =
    gender === 'woman' ? WOMAN_OUTFIT_STYLES : MAN_OUTFIT_STYLES;
  const outfitStyle = allowedOutfits.includes(draft.outfitStyle)
    ? draft.outfitStyle
    : gender === 'woman'
      ? 'saree'
      : 'kurta';
  const hairStyle =
    draft.hairStyle === 'long' && gender === 'man'
      ? 'short'
      : draft.hairStyle === 'short' && gender === 'woman' && autoAdjustHair
        ? 'long'
        : draft.hairStyle;
  return { gender, outfitStyle, hairStyle };
}

interface AvatarTraitStepBodyProps {
  step: number;
  draft: HumanAppearanceTraits;
  autoAdjustHairOnGenderChange?: boolean;
  onPatch: (patch: Partial<HumanAppearanceTraits>) => void;
}

export const AvatarTraitStepBody: React.FC<AvatarTraitStepBodyProps> = ({
  step,
  draft,
  autoAdjustHairOnGenderChange = true,
  onPatch,
}) => {
  const { t } = useI18n();

  const renderChipRow = <T extends string>(
    label: string,
    options: readonly T[],
    value: T,
    onSelect: (val: T) => void,
  ) => (
    <div className="flex flex-col gap-1.5">
      <span className="font-pixel-display text-[8px] text-[#575045] uppercase leading-tight">
        {label}
      </span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const active = value === opt;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onSelect(opt)}
              className={`flex-1 min-w-[82px] min-h-[40px] py-2 px-2.5 border-2 border-[#1d1b18] font-pixel-display text-[8px] leading-tight text-center uppercase cursor-pointer ${
                active ? 'bg-[#1d1b18] text-[#f6f2e8]' : 'bg-white text-[#1d1b18]'
              }`}
            >
              {t(`avatar.opt.${opt}` as I18nKey)}
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderSwatchRow = (
    label: string,
    swatches: readonly string[],
    value: string,
    onSelect: (hex: string) => void,
  ) => (
    <div className="flex flex-col gap-1.5">
      <span className="font-pixel-display text-[8px] text-[#575045] uppercase leading-tight">
        {label}
      </span>
      <div className="grid grid-cols-4 gap-2">
        {swatches.map((hex) => {
          const active = value.toUpperCase() === hex.toUpperCase();
          return (
            <button
              key={hex}
              type="button"
              aria-label={`${label} ${hex}`}
              onClick={() => onSelect(hex)}
              className={`h-9 border-2 cursor-pointer ${
                active ? 'border-[#1d1b18] ring-2 ring-[#f4b41b]' : 'border-[#575045]'
              }`}
              style={{ backgroundColor: hex }}
            />
          );
        })}
      </div>
    </div>
  );

  const dressOptions = draft.gender === 'woman' ? WOMAN_OUTFIT_STYLES : MAN_OUTFIT_STYLES;

  if (step === 1) {
    return renderChipRow(t('avatar.label.select'), GENDERS, draft.gender, (gender) =>
      onPatch(applyAvatarGenderSelection(draft, gender, autoAdjustHairOnGenderChange)),
    );
  }
  if (step === 2) {
    return renderChipRow(t('avatar.label.height'), HEIGHT_STYLES, draft.height, (height) =>
      onPatch({ height }),
    );
  }
  if (step === 3) {
    return renderChipRow(t('avatar.label.face'), FACE_SHAPES, draft.faceShape, (faceShape) =>
      onPatch({ faceShape }),
    );
  }
  if (step === 4) {
    return (
      <div className="flex flex-col gap-2.5">
        {renderChipRow(t('avatar.label.hairStyle'), HAIR_STYLES, draft.hairStyle, (hairStyle) =>
          onPatch({ hairStyle }),
        )}
        {renderSwatchRow(t('avatar.label.hairColour'), HAIR_COLORS, draft.hairColor, (hairColor) =>
          onPatch({ hairColor }),
        )}
        {renderSwatchRow(t('avatar.label.skinTone'), SKIN_TONES, draft.skinTone, (skinTone) =>
          onPatch({ skinTone }),
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2.5">
      {renderChipRow(t('avatar.label.dress'), dressOptions, draft.outfitStyle, (outfitStyle) =>
        onPatch({ outfitStyle }),
      )}
      {renderSwatchRow(t('avatar.label.dressColour'), DRESS_COLORS, draft.dressColor, (dressColor) =>
        onPatch({ dressColor }),
      )}
    </div>
  );
};
