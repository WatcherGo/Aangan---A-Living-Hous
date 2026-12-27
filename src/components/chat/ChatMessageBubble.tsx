import React from 'react';
import { ChatMessage, formatMessageTime, getLanguageLabel } from '../../types/chat';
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
  const showOriginal = message.originalText.trim() !== message.translatedText.trim();
  const isOwn = message.isOwnMessage !== false;
  const senderLabel = isOwn ? 'You' : message.senderName || 'Family';
  const hasAudio = Boolean(message.audioUrl || message.audioBase64);

  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <article
        className={`w-full max-w-[90%] sm:max-w-[78%] pixel-box p-3 sm:p-3.5 flex flex-col gap-2 ${
          isOwn ? 'bg-[#fffdf7]' : 'bg-[#f6f2e8]'
        }`}
      >
        <div className="flex items-center justify-between gap-3 text-[#575045] font-pixel-body text-base sm:text-lg leading-none">
          <span className="truncate">
            {senderLabel} to {message.recipientLabel} · {getLanguageLabel(message.targetLanguageCode)}
          </span>
          <span className="tabular-nums shrink-0">{formatMessageTime(message.createdAtIso)}</span>
        </div>

        <p className="font-pixel-body text-2xl leading-snug text-[#1d1b18] break-words">
          {message.translatedText}
        </p>

        {showOriginal ? (
          <p className="font-pixel-body text-lg leading-snug text-[#575045] border-t border-[#d5cdba] pt-1.5 break-words">
            Sent: {message.originalText}
          </p>
        ) : null}

        <div className="flex items-center pt-0.5">
          <button
            type="button"
            disabled={!hasAudio}
            onClick={() => onTogglePlay(message)}
            className={`min-h-[40px] px-3 flex items-center gap-2 font-pixel-display text-[9px] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18] ${
              isPlaying ? 'pixel-btn-primary' : 'bg-[#d4deb3] text-[#1e2819] border-2 border-[#1d1b18] hover:bg-[#c6d39d]'
            }`}
          >
            <PixelSpeakerOnIcon className="w-3.5 h-3.5" />
            <span>{isPlaying ? 'STOP AUDIO' : hasAudio ? 'PLAY VOICE' : 'NO AUDIO'}</span>
          </button>
        </div>
      </article>
    </div>
  );
};
