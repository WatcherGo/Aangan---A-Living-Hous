import React from 'react';
import { useI18n } from '../../i18n/I18nContext';
import {
  ChatMessage,
  ChatThreadId,
  FAMILY_GROUP_ID,
  formatMessageTime,
  getGiftOption,
  getLanguageLabel,
} from '../../types/chat';
import { FamilyMember } from '../../types/family';
import { PixelChevronRightIcon, PixelFamilyNavIcon } from '../pixel/PixelIcons';

interface ChatThreadListProps {
  members: FamilyMember[];
  activeThreadId: ChatThreadId;
  messages: ChatMessage[];
  onSelectThread: (threadId: ChatThreadId) => void;
}

function getLastMessage(messages: ChatMessage[], threadId: ChatThreadId): ChatMessage | undefined {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].threadId === threadId) {
      return messages[i];
    }
  }
  return undefined;
}

function formatThreadPreview(message: ChatMessage): string {
  if (!message.giftType) return message.translatedText;
  const gift = getGiftOption(message.giftType);
  const text = message.translatedText.trim();
  return text && text !== gift.sentLabel
    ? `Gift (${gift.label}): ${text}`
    : gift.sentLabel;
}

export const ChatThreadList: React.FC<ChatThreadListProps> = ({
  members,
  activeThreadId,
  messages,
  onSelectThread,
}) => {
  const { t } = useI18n();
  const groupLast = getLastMessage(messages, FAMILY_GROUP_ID);
  const groupSelected = activeThreadId === FAMILY_GROUP_ID;

  return (
    <aside
      aria-label={t('chat.conversationsAria')}
      className="flex flex-col min-h-0 h-full bg-[#f6f2e8] md:border-r-2 md:border-[#1d1b18] overflow-y-auto"
    >
      <div className="px-3.5 py-2.5 border-b-2 border-[#1d1b18] bg-[#eae4d3] shrink-0">
        <span className="font-pixel-display text-[10px] tracking-wide text-[#575045] leading-tight">
          {t('chat.sharedGroup')}
        </span>
      </div>

      <button
        type="button"
        onClick={() => onSelectThread(FAMILY_GROUP_ID)}
        className={`w-full px-3.5 py-3 flex items-center justify-between gap-2.5 text-left border-b-2 border-[#1d1b18] cursor-pointer transition-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1d1b18] ${
          groupSelected
            ? 'bg-[#1d1b18] text-[#f6f2e8]'
            : 'bg-[#f6f2e8] text-[#1d1b18] hover:bg-[#ffffff]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-11 h-11 border-2 flex items-center justify-center shrink-0 ${
              groupSelected
                ? 'bg-[#b93524] border-[#f6f2e8] text-[#f6f2e8]'
                : 'bg-[#2e4a3d] border-[#1d1b18] text-[#f6f2e8]'
            }`}
            aria-hidden="true"
          >
            <PixelFamilyNavIcon className="w-5 h-5" />
          </div>

          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-pixel-display text-[10px] sm:text-[11px] truncate leading-tight">
                {t('chat.familyGroup')}
              </span>
            </div>
            <span
              className={`font-pixel-body text-lg leading-tight truncate ${
                groupSelected ? 'text-[#d5cdba]' : 'text-[#575045]'
              }`}
            >
              {groupLast
                ? formatThreadPreview(groupLast)
                : t('chat.groupEmptySubtitle', { count: members.length })}
            </span>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          {groupLast ? (
            <span
              className={`font-pixel-body text-base tabular-nums ${
                groupSelected ? 'text-[#d5cdba]' : 'text-[#575045]'
              }`}
            >
              {formatMessageTime(groupLast.createdAtIso)}
            </span>
          ) : (
            <PixelChevronRightIcon className="w-3.5 h-3.5 md:hidden" />
          )}
        </div>
      </button>

      <div className="px-3.5 py-2 border-b-2 border-[#1d1b18] bg-[#eae4d3] shrink-0">
        <span className="font-pixel-display text-[10px] tracking-wide text-[#575045] leading-tight">
          {t('chat.directMessages')}
        </span>
      </div>

      <ul className="flex-1 min-h-0">
        {members.map((member) => {
          const isSelected = activeThreadId === member.id;
          const lastMsg = getLastMessage(messages, member.id);

          return (
            <li key={member.id}>
              <button
                type="button"
                onClick={() => onSelectThread(member.id)}
                className={`w-full px-3.5 py-3 flex items-center justify-between gap-2.5 text-left border-b border-[#d5cdba] cursor-pointer transition-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1d1b18] ${
                  isSelected
                    ? 'bg-[#1d1b18] text-[#f6f2e8]'
                    : 'bg-[#f6f2e8] text-[#1d1b18] hover:bg-[#ffffff]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 border-2 flex items-center justify-center shrink-0 font-pixel-display text-xs text-[#f6f2e8] ${
                      isSelected ? 'border-[#f6f2e8]' : 'border-[#1d1b18]'
                    }`}
                    style={{ backgroundColor: member.badgeColor }}
                    aria-hidden="true"
                  >
                    {member.name.slice(0, 1).toUpperCase()}
                  </div>

                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="font-pixel-display text-[10px] truncate leading-tight">
                      {member.name}
                    </span>
                    <span
                      className={`font-pixel-body text-lg leading-tight truncate ${
                        isSelected ? 'text-[#d5cdba]' : 'text-[#575045]'
                      }`}
                    >
                      {lastMsg
                        ? formatThreadPreview(lastMsg)
                        : t('chat.memberSubtitle', {
                            relation: member.relation,
                            lang: getLanguageLabel(member.defaultLanguageCode),
                          })}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  {lastMsg ? (
                    <span
                      className={`font-pixel-body text-base tabular-nums ${
                        isSelected ? 'text-[#d5cdba]' : 'text-[#575045]'
                      }`}
                    >
                      {formatMessageTime(lastMsg.createdAtIso)}
                    </span>
                  ) : (
                    <PixelChevronRightIcon className="w-3.5 h-3.5 md:hidden" />
                  )}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
};
