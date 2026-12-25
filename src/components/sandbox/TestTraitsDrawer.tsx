import React from 'react';
import { EnergyStyle, IdleHabit, SocialStyle } from '../../types/pet';
import { DogSoundType } from '../../utils/retroAudio';
import { PixelCloseIcon } from '../pixel/PixelIcons';
import { QuirkId, SandboxBehaviorConfig } from './SandboxRoomCanvas';

interface TestTraitsDrawerProps {
  isOpen: boolean;
  behavior: SandboxBehaviorConfig;
  voiceSize: number;
  activeTestSound?: DogSoundType | null;
  onChangeBehavior: (next: SandboxBehaviorConfig) => void;
  onChangeVoiceSize: (next: number) => void;
  onTestSound: (type: DogSoundType) => void;
  onClose: () => void;
  onBackToUploadSetup: () => void;
}

const ENERGY_OPTIONS: EnergyStyle[] = ['zoomies', 'balanced', 'chill', 'sleepy'];
const SOCIAL_OPTIONS: SocialStyle[] = ['bold', 'curious', 'gentle', 'shy'];
const IDLE_OPTIONS: { id: IdleHabit; label: string }[] = [
  { id: 'wander', label: 'WANDER' },
  { id: 'curled_nap', label: 'CURLED NAP' },
  { id: 'window_watch', label: 'WINDOW' },
  { id: 'sit_alert', label: 'SIT ALERT' },
];
const QUIRK_OPTIONS: { id: QuirkId; label: string }[] = [
  { id: 'head_tilt', label: 'HEAD TILT' },
  { id: 'happy_spin', label: 'SPIN' },
  { id: 'tail_wag', label: 'TAIL WAG' },
  { id: 'quick_bounce', label: 'BOUNCE' },
];
const SOUND_TEST_OPTIONS: { id: DogSoundType; label: string }[] = [
  { id: 'bark', label: 'BARK' },
  { id: 'yip', label: 'YIP' },
  { id: 'grumble', label: 'PLAY' },
  { id: 'pant', label: 'PANT' },
  { id: 'whine', label: 'WHINE' },
  { id: 'snore', label: 'SNORE' },
];

export const TestTraitsDrawer: React.FC<TestTraitsDrawerProps> = ({
  isOpen,
  behavior,
  voiceSize,
  activeTestSound,
  onChangeBehavior,
  onChangeVoiceSize,
  onTestSound,
  onClose,
  onBackToUploadSetup,
}) => {
  if (!isOpen) return null;

  const toggleQuirk = (quirk: QuirkId) => {
    const exists = behavior.signatureQuirks.includes(quirk);
    const nextQuirks = exists
      ? behavior.signatureQuirks.filter((q) => q !== quirk)
      : [...behavior.signatureQuirks, quirk];
    onChangeBehavior({ ...behavior, signatureQuirks: nextQuirks });
  };

  const pitchScale = (1.42 - voiceSize * 0.77).toFixed(2);

  return (
    <section
      aria-label="Test traits drawer"
      className="absolute inset-x-0 bottom-0 z-30 bg-[#f6f2e8] border-t-2 border-[#1d1b18] px-3 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] flex flex-col gap-2.5 max-h-[60dvh] overflow-y-auto"
    >
      <div className="flex items-center justify-between gap-2 border-b-2 border-[#1d1b18] pb-2">
        <h2 className="font-pixel-display text-[10px] text-[#1d1b18]">
          TEST TRAITS (LIVE)
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close test traits"
          className="pixel-btn-surface min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer shrink-0"
        >
          <PixelCloseIcon className="w-3.5 h-3.5 text-[#1d1b18]" />
        </button>
      </div>

      {/* Sound Test Panel */}
      <div className="flex flex-col gap-1.5 bg-[#eae4d3] border-2 border-[#1d1b18] p-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-pixel-display text-[8px] text-[#1d1b18]">
            SOUND TEST
          </span>
          <span className="font-pixel-display text-[7px] text-[#575045]">
            PITCH {pitchScale}X
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {SOUND_TEST_OPTIONS.map((opt) => {
            const active = activeTestSound === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onTestSound(opt.id)}
                className={`min-h-[34px] px-1 font-pixel-display text-[8px] border-2 border-[#1d1b18] cursor-pointer active:translate-y-[1px] ${
                  active
                    ? 'bg-[#b93524] text-white'
                    : 'bg-white text-[#1d1b18] hover:bg-[#f6f2e8]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-1 pt-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-pixel-display text-[7px] text-[#575045]">
              SMALL PUPPY
            </span>
            <span className="font-pixel-display text-[7px] text-[#575045]">
              BIG DOG
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={voiceSize}
            onChange={(e) => onChangeVoiceSize(Number(e.target.value))}
            aria-label="Dog voice pitch and size from small puppy to big dog"
            className="pixel-slider w-full cursor-pointer"
          />
        </div>
      </div>

      {/* Energy Style */}
      <div className="flex flex-col gap-1">
        <span className="font-pixel-display text-[8px] text-[#575045]">
          ENERGY STYLE
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          {ENERGY_OPTIONS.map((opt) => {
            const active = behavior.energyStyle === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => onChangeBehavior({ ...behavior, energyStyle: opt })}
                className={`min-h-[34px] px-1 font-pixel-display text-[8px] uppercase border-2 border-[#1d1b18] cursor-pointer truncate ${
                  active
                    ? 'bg-[#1d1b18] text-[#f6f2e8]'
                    : 'bg-white text-[#1d1b18]'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      </div>

      {/* Social Style */}
      <div className="flex flex-col gap-1">
        <span className="font-pixel-display text-[8px] text-[#575045]">
          SOCIAL STYLE (TAP ROOM)
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          {SOCIAL_OPTIONS.map((opt) => {
            const active = behavior.socialStyle === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => onChangeBehavior({ ...behavior, socialStyle: opt })}
                className={`min-h-[34px] px-1 font-pixel-display text-[8px] uppercase border-2 border-[#1d1b18] cursor-pointer truncate ${
                  active
                    ? 'bg-[#1d1b18] text-[#f6f2e8]'
                    : 'bg-white text-[#1d1b18]'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      </div>

      {/* Idle Habit */}
      <div className="flex flex-col gap-1">
        <span className="font-pixel-display text-[8px] text-[#575045]">
          IDLE HABIT
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          {IDLE_OPTIONS.map((opt) => {
            const active = behavior.idleHabit === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeBehavior({ ...behavior, idleHabit: opt.id })}
                className={`min-h-[34px] px-1 font-pixel-display text-[8px] border-2 border-[#1d1b18] cursor-pointer truncate ${
                  active
                    ? 'bg-[#1d1b18] text-[#f6f2e8]'
                    : 'bg-white text-[#1d1b18]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Signature Quirks */}
      <div className="flex flex-col gap-1">
        <span className="font-pixel-display text-[8px] text-[#575045]">
          QUIRKS
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          {QUIRK_OPTIONS.map((opt) => {
            const active = behavior.signatureQuirks.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggleQuirk(opt.id)}
                className={`min-h-[32px] px-1 font-pixel-display text-[8px] border-2 border-[#1d1b18] cursor-pointer truncate ${
                  active
                    ? 'bg-[#b93524] text-white'
                    : 'bg-white text-[#1d1b18]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tucked Upload Setup navigation */}
      <div className="pt-1 border-t-2 border-[#1d1b18] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToUploadSetup}
          className="font-pixel-display text-[9px] text-[#1d1b18] underline underline-offset-4 cursor-pointer py-1.5"
        >
          Back to Upload Setup
        </button>
        <span className="font-pixel-body text-base text-[#575045]">
          LIVE ROOM
        </span>
      </div>
    </section>
  );
};
