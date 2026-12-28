import React from 'react';
import { Bell } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import {
  ChatMessage,
  formatMessageTime,
  getGiftOption,
  getLanguageLabel,
} from '../../types/chat';
import { GiftGlyph } from '../pixel/GiftGlyph';
import { PixelSpeakerOnIcon } from '../pixel/PixelIcons';

interface ChatMessageBubbleProps {
  message: ChatMessage;
  isPlaying: boolean;
  onTogglePlay: (message: ChatMessage) => void;
}

export const ChatMessageBubble: React.FC<ChatMessageBubbleProps> = ({
  message,
  isPlaying,
  onTogglePlay,
}) => {
  const { t } = useI18n();
  const showOriginal = message.originalText.trim() !== message.translatedText.trim();
  const isOwn = message.isOwnMessage !== false;
  const senderLabel = isOwn ? t('chat.you') : message.senderName || t('chat.familyFallback');
  const hasAudio = Boolean(message.audioUrl || message.audioBase64);
  const giftOption = message.giftType ? getGiftOption(message.giftType) : null;
  const giftNote =
    giftOption && message.translatedText.trim() !== giftOption.sentLabel
      ? message.translatedText.trim()
      : null;

  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <article
        className={`w-full max-w-[90%] sm:max-w-[78%] pixel-box p-3 sm:p-3.5 flex flex-col gap-2 ${
          isOwn ? 'bg-[#fffdf7]' : 'bg-[#f6f2e8]'
        }`}
      >
        <div className="flex items-center justify-between gap-3 text-[#575045] font-pixel-body text-base sm:text-lg leading-tight">
          <span className="truncate">
            {t('chat.sentTo', {
              sender: senderLabel,
              recipient: message.recipientLabel,
              lang: getLanguageLabel(message.targetLanguageCode),
            })}
          </span>
          <span className="tabular-nums shrink-0">{formatMessageTime(message.createdAtIso)}</span>
        </div>

        {giftOption ? (
          <div className="flex flex-col gap-1.5">
            <div className="inline-flex self-start items-center gap-2 bg-[#f4e5c3] border-2 border-[#1d1b18] px-2.5 py-1.5">
              <GiftGlyph giftType={giftOption.type} className="w-5 h-5" />
              <span className="font-pixel-display text-[9px] text-[#1d1b18] uppercase">
                GIFT: {giftOption.label}
              </span>
            </div>
            {giftNote ? (
              <p className="font-pixel-body text-2xl leading-snug text-[#1d1b18] break-words">
                {giftNote}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {message.isReminder ? (
              <div className="inline-flex self-start items-center gap-1.5 bg-[#fef08a] border-2 border-[#1d1b18] px-2 py-1">
                <Bell className="w-3.5 h-3.5 text-[#1d1b18]" strokeWidth={2.2} aria-hidden="true" />
                <span className="font-pixel-display text-[8px] text-[#1d1b18] uppercase">
                  REMINDER
                </span>
              </div>
            ) : null}
            <p className="font-pixel-body text-2xl leading-snug text-[#1d1b18] break-words">
              {message.translatedText}
            </p>
          </div>
        )}

        {showOriginal ? (
          <p className="font-pixel-body text-lg leading-snug text-[#575045] border-t border-[#d5cdba] pt-1.5 break-words">
            {t('chat.sentOriginal', { text: message.originalText })}
          </p>
        ) : null}

        {!giftOption || hasAudio ? (
          <div className="flex items-center pt-0.5">
            <button
              type="button"
              disabled={!hasAudio}
              onClick={() => onTogglePlay(message)}
              className={`min-h-[40px] px-3 py-1.5 flex items-center gap-2 font-pixel-display text-[9px] leading-tight shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18] ${
                isPlaying ? 'pixel-btn-primary' : 'bg-[#d4deb3] text-[#1e2819] border-2 border-[#1d1b18] hover:bg-[#c6d39d]'
              }`}
            >
              <PixelSpeakerOnIcon className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isPlaying
                  ? t('chat.stopAudio')
                  : hasAudio
                    ? t('chat.playVoice')
                    : t('chat.noAudio')}
              </span>
            </button>
          </div>
        ) : null}
      </article>
    </div>
  );
};
