import React, { useEffect, useState } from 'react';
import {
  Candy,
  Flame,
  Flower2,
  Gift,
  Hand,
  Heart,
  MessageSquare,
  Phone,
  Send,
} from 'lucide-react';
import {
  GIFT_OPTIONS,
  GiftType,
  MAX_GIFT_NOTE_LENGTH,
} from '../../types/chat';
import { buildTelHref, FamilyMember } from '../../types/family';

interface MemberActionMenuProps {
  member: FamilyMember;
  isDemo: boolean;
  canEditPhone: boolean;
  onMessage: (member: FamilyMember) => void;
  onAddNumber: (member: FamilyMember) => void;
  onSendGift: (member: FamilyMember, giftType: GiftType, note: string) => Promise<void>;
  onWave: (member: FamilyMember) => void;
  onClose: () => void;
}

const GIFT_ICON_MAP: Record<GiftType, React.FC<{ className?: string }>> = {
  flower: Flower2,
  sweets: Candy,
  diya: Flame,
  heart: Heart,
};

export const MemberActionMenu: React.FC<MemberActionMenuProps> = ({
  member,
  isDemo,
  canEditPhone,
  onMessage,
  onAddNumber,
  onSendGift,
  onWave,
  onClose,
}) => {
  const [mode, setMode] = useState<'actions' | 'gift'>('actions');
  const [selectedGift, setSelectedGift] = useState<GiftType>('flower');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setMode('actions');
    setSelectedGift('flower');
    setNote('');
    setSending(false);
    setErrorMsg(null);
  }, [member.id]);

  const telHref = isDemo ? null : buildTelHref(member.phoneNumber);
  const stopEvent = (event: React.SyntheticEvent) => {
    event.stopPropagation();
  };

  const handleGiftSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setErrorMsg(null);
    try {
      await onSendGift(member, selectedGift, note.trim().slice(0, MAX_GIFT_NOTE_LENGTH));
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Could not send gift. Please try again.',
      );
      setSending(false);
    }
  };

  const baseTileClasses =
    'min-h-[52px] px-1.5 py-2 flex flex-col items-center justify-center gap-1 border-2 border-[#1d1b18] font-pixel-display text-[7px] leading-none uppercase cursor-pointer select-none transition-none shadow-[inset_-2px_-2px_0_rgba(0,0,0,0.22),inset_2px_2px_0_rgba(255,255,255,0.24)] active:translate-y-[1px] active:shadow-[inset_2px_2px_0_rgba(0,0,0,0.25)] disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none disabled:active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]';

  return (
    <div
      role="region"
      aria-label={`${member.name} actions`}
      onPointerDown={stopEvent}
      onPointerUp={stopEvent}
      onClick={stopEvent}
      className="absolute bottom-3 inset-x-3 sm:inset-x-auto sm:left-3 z-20 bg-[#f6f2e8] border-2 border-[#1d1b18] p-2.5 shadow-[4px_4px_0_#1d1b18] flex flex-col gap-2 sm:min-w-[290px] sm:max-w-[340px]"
    >
      {/* Header matching pet action card exactly */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-pixel-display text-[10px] text-[#1d1b18] uppercase truncate">
            {member.name}
          </span>
          <span className="bg-[#d5cdba] border border-[#1d1b18] px-1.5 py-0.5 font-pixel-display text-[7px] text-[#575045] uppercase shrink-0">
            {member.relation}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close member menu"
          className="bg-white border-2 border-[#1d1b18] px-1.5 py-0.5 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer shrink-0 active:bg-[#eae4d3]"
        >
          X
        </button>
      </div>

      {mode === 'actions' ? (
        <div className="grid grid-cols-4 gap-1.5">
          {/* Message = blue chat bubble */}
          <button
            type="button"
            onClick={() => onMessage(member)}
            className={`${baseTileClasses} bg-[#2563eb] text-white hover:bg-[#1d4ed8] active:bg-[#1e40af]`}
          >
            <MessageSquare className="w-5 h-5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
            <span>MESSAGE</span>
          </button>

          {/* Call = green phone (disabled in demo or when no number & cannot edit) */}
          {isDemo ? (
            <button
              type="button"
              disabled
              aria-label="Call unavailable in demo"
              className={`${baseTileClasses} bg-[#9ca3af] text-[#1d1b18] border-[#575045]`}
            >
              <Phone className="w-5 h-5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
              <span>CALL</span>
            </button>
          ) : telHref ? (
            <a
              href={telHref}
              onClick={onClose}
              className={`${baseTileClasses} bg-[#15803d] text-white hover:bg-[#166534] active:bg-[#14532d] no-underline`}
            >
              <Phone className="w-5 h-5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
              <span>CALL</span>
            </a>
          ) : canEditPhone ? (
            <button
              type="button"
              onClick={() => onAddNumber(member)}
              className={`${baseTileClasses} bg-[#15803d] text-white hover:bg-[#166534] active:bg-[#14532d]`}
            >
              <Phone className="w-5 h-5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
              <span>ADD #</span>
            </button>
          ) : (
            <button
              type="button"
              disabled
              aria-label="No phone number"
              className={`${baseTileClasses} bg-[#9ca3af] text-[#1d1b18] border-[#575045]`}
            >
              <Phone className="w-5 h-5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
              <span>CALL</span>
            </button>
          )}

          {/* Gift = pink gift box */}
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setMode('gift');
            }}
            className={`${baseTileClasses} bg-[#be185d] text-white hover:bg-[#9d174d] active:bg-[#831843]`}
          >
            <Gift className="w-5 h-5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
            <span>GIFT</span>
          </button>

          {/* Wave = yellow hand (dark ink for crisp contrast) */}
          <button
            type="button"
            onClick={() => onWave(member)}
            className={`${baseTileClasses} bg-[#f4b41b] text-[#1d1b18] hover:bg-[#e5a610] active:bg-[#ca8a04]`}
          >
            <Hand className="w-5 h-5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
            <span>WAVE</span>
          </button>
        </div>
      ) : (
        <form onSubmit={handleGiftSubmit} className="flex flex-col gap-2">
          <div className="grid grid-cols-4 gap-1.5">
            {GIFT_OPTIONS.map((option) => {
              const Icon = GIFT_ICON_MAP[option.type];
              const active = selectedGift === option.type;
              return (
                <button
                  key={option.type}
                  type="button"
                  disabled={sending}
                  onClick={() => setSelectedGift(option.type)}
                  className={`min-h-[50px] px-1 py-1.5 flex flex-col items-center justify-center gap-1 border-2 border-[#1d1b18] font-pixel-display text-[7px] leading-none uppercase cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'bg-[#be185d] text-white shadow-[inset_-2px_-2px_0_rgba(0,0,0,0.22),inset_2px_2px_0_rgba(255,255,255,0.22)]'
                      : 'bg-white text-[#1d1b18] hover:bg-[#eae4d3]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={MAX_GIFT_NOTE_LENGTH}
            disabled={sending}
            placeholder="Optional short note"
            aria-label="Optional gift note"
            className="w-full min-h-[36px] bg-white border-2 border-[#1d1b18] px-2.5 font-pixel-body text-lg leading-none text-[#1d1b18] placeholder:text-[#6b6356] focus:outline-2 focus:outline-offset-1 focus:outline-[#1d1b18]"
          />

          {errorMsg ? (
            <p
              role="alert"
              className="bg-[#fbe8e5] border-2 border-[#701c11] px-2 py-1 font-pixel-body text-base leading-tight text-[#701c11]"
            >
              {errorMsg}
            </p>
          ) : null}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={sending}
              onClick={() => {
                setErrorMsg(null);
                setMode('actions');
              }}
              className="pixel-btn-surface min-h-[36px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer disabled:opacity-50"
            >
              BACK
            </button>
            <button
              type="submit"
              disabled={sending}
              className="flex-1 min-h-[36px] px-3 bg-[#be185d] hover:bg-[#9d174d] active:bg-[#831843] text-white border-2 border-[#1d1b18] shadow-[inset_-2px_-2px_0_rgba(0,0,0,0.22),inset_2px_2px_0_rgba(255,255,255,0.22)] flex items-center justify-center gap-1.5 font-pixel-display text-[8px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Send className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
              <span>{sending ? 'SENDING...' : 'SEND GIFT'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
