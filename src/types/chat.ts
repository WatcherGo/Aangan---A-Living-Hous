import { SARVAM_LANGUAGES, SarvamLanguageCode } from './family';

export const FAMILY_GROUP_ID = 'family-group';
export const FAMILY_GROUP_NAME = 'Family Group';

export type ChatThreadId = typeof FAMILY_GROUP_ID | string;

export type GiftType = 'flower' | 'sweets' | 'diya' | 'heart';

export const MAX_GIFT_NOTE_LENGTH = 120;

export interface GiftOption {
  type: GiftType;
  label: string;
  sentLabel: string;
}

export const GIFT_OPTIONS: readonly GiftOption[] = [
  { type: 'flower', label: 'Flower', sentLabel: 'Sent a flower' },
  { type: 'sweets', label: 'Sweets', sentLabel: 'Sent sweets' },
  { type: 'diya', label: 'Diya', sentLabel: 'Sent a diya' },
  { type: 'heart', label: 'Heart', sentLabel: 'Sent a heart' },
];

export function getGiftOption(giftType: GiftType): GiftOption {
  return GIFT_OPTIONS.find((item) => item.type === giftType) ?? GIFT_OPTIONS[0];
}

export interface ChatMessage {
  id: string;
  threadId: ChatThreadId;
  senderMemberId?: string | null;
  senderName?: string;
  isOwnMessage?: boolean;
  recipientLabel: string;
  originalText: string;
  translatedText: string;
  targetLanguageCode: SarvamLanguageCode;
  giftType?: GiftType;
  isReminder?: boolean;
  audioBase64?: string;
  audioUrl?: string | null;
  createdAtIso: string;
}

export function getLanguageLabel(code: SarvamLanguageCode): string {
  return SARVAM_LANGUAGES.find((item) => item.code === code)?.label || code;
}

export function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
