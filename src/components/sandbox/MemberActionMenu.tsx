import React, { useEffect, useState } from 'react';
import {
  GIFT_OPTIONS,
  GiftType,
  MAX_GIFT_NOTE_LENGTH,
} from '../../types/chat';
import { buildTelHref, FamilyMember } from '../../types/family';
import { GiftGlyph } from '../pixel/GiftGlyph';
import {
  PixelChatNavIcon,
  PixelCloseIcon,
  PixelGiftIcon,
  PixelPhoneIcon,
  PixelSendIcon,
  PixelWaveIcon,
} from '../pixel/PixelIcons';

interface MemberActionMenuProps {
  member: FamilyMember;
  isDemo: boolean;
  canEditPhone: boolean;
  menuElementRef: React.MutableRefObject<HTMLDivElement | null>;
  onMessage: (member: FamilyMember) => void;
  onAddNumber: (member: FamilyMember) => void;
  onSendGift: (member: FamilyMember, giftType: GiftType, note: string) => Promise<void>;
  onWave: (member: FamilyMember) => void;
  onClose: () => void;
}

export const MemberActionMenu: React.FC<MemberActionMenuProps> = ({
  member,
  isDemo,
  canEditPhone,
  menuElementRef,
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

  return (
    <>
      {/* Transparent click-catcher: outside tap closes menu without walking my character */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[24]"
        onPointerDown={(e) => {
          e.stopPropagation();
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
        }}
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      />

      <div
        ref={(el) => {
          menuElementRef.current = el;
        }}
        role="dialog"
        aria-label={`${member.name} actions`}
        onPointerDown={stopEvent}
        onPointerUp={stopEvent}
        onClick={stopEvent}
        style={{ visibility: 'hidden' }}
        className={`absolute top-0 left-0 z-30 bg-[#f6f2e8] border-2 border-[#1d1b18] shadow-[4px_4px_0_#1d1b18] p-2 ${
          mode === 'gift' ? 'w-[228px]' : 'w-[196px]'
        } max-w-[calc(100%-16px)]`}
      >
        <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b-2 border-[#d5cdba]">
          <span className="font-pixel-display text-[9px] text-[#1d1b18] uppercase truncate">
            {mode === 'gift' ? `GIFT ${member.name}` : member.name}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close member menu"
            className="bg-white border border-[#1d1b18] w-6 h-6 flex items-center justify-center text-[#1d1b18] cursor-pointer shrink-0 hover:bg-[#eae4d3]"
          >
            <PixelCloseIcon className="w-3 h-3" />
          </button>
        </div>

        {mode === 'actions' ? (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onMessage(member)}
              className="pixel-btn-surface min-h-[38px] px-2 flex items-center justify-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer"
            >
              <PixelChatNavIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Message</span>
            </button>

            {isDemo ? null : telHref ? (
              <a
                href={telHref}
                onClick={onClose}
                className="pixel-btn-primary min-h-[38px] px-2 flex items-center justify-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] no-underline"
              >
                <PixelPhoneIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Call</span>
              </a>
            ) : canEditPhone ? (
              <button
                type="button"
                onClick={() => onAddNumber(member)}
                className="pixel-btn-surface min-h-[38px] px-1.5 flex items-center justify-center gap-1 border-2 border-[#1d1b18] font-pixel-display text-[7px] text-[#1d1b18] cursor-pointer leading-tight text-center"
              >
                <PixelPhoneIcon className="w-3 h-3 shrink-0" />
                <span>Add number</span>
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="bg-[#eae4d3] min-h-[38px] px-2 flex items-center justify-center gap-1.5 border-2 border-[#a39a88] font-pixel-display text-[8px] text-[#7a7264] cursor-not-allowed"
              >
                <PixelPhoneIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Call</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setMode('gift');
              }}
              className="pixel-btn-surface min-h-[38px] px-2 flex items-center justify-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer"
            >
              <PixelGiftIcon className="w-3.5 h-3.5 text-[#b93524] shrink-0" />
              <span>Gift</span>
            </button>

            <button
              type="button"
              onClick={() => onWave(member)}
              className="pixel-btn-surface min-h-[38px] px-2 flex items-center justify-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer"
            >
              <PixelWaveIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Wave</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleGiftSubmit} className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-1.5">
              {GIFT_OPTIONS.map((option) => {
                const active = selectedGift === option.type;
                return (
                  <button
                    key={option.type}
                    type="button"
                    disabled={sending}
                    onClick={() => setSelectedGift(option.type)}
                    className={`min-h-[36px] px-2 flex items-center justify-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[8px] cursor-pointer ${
                      active
                        ? 'bg-[#f4b41b] text-[#1d1b18]'
                        : 'bg-white text-[#1d1b18] hover:bg-[#eae4d3]'
                    }`}
                  >
                    <GiftGlyph giftType={option.type} className="w-3.5 h-3.5" />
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
              className="w-full min-h-[34px] bg-white border-2 border-[#1d1b18] px-2 font-pixel-body text-lg leading-none text-[#1d1b18] placeholder:text-[#6b6356] focus:outline-2 focus:outline-offset-1 focus:outline-[#1d1b18]"
            />

            {errorMsg ? (
              <p
                role="alert"
                className="bg-[#fbe8e5] border border-[#701c11] px-2 py-1 font-pixel-body text-base leading-tight text-[#701c11]"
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
                className="pixel-btn-surface min-h-[34px] px-2 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer disabled:opacity-50"
              >
                BACK
              </button>
              <button
                type="submit"
                disabled={sending}
                className="pixel-btn-primary flex-1 min-h-[34px] px-2 flex items-center justify-center gap-1.5 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer disabled:opacity-50"
              >
                <PixelSendIcon className="w-3 h-3 shrink-0" />
                <span>{sending ? 'SENDING...' : 'SEND GIFT'}</span>
              </button>
            </div>
          </form>
        )}

        <span
          className="absolute left-1/2 -bottom-[7px] -translate-x-1/2 w-2.5 h-2.5 bg-[#f6f2e8] border-r-2 border-b-2 border-[#1d1b18] rotate-45 pointer-events-none"
          aria-hidden="true"
        />
      </div>
    </>
  );
};
