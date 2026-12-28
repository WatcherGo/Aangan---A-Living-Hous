import { SARVAM_LANGUAGES, SarvamLanguageCode } from './family';

export const FAMILY_GROUP_ID = 'family-group';
export const FAMILY_GROUP_NAME = 'Family Group';

export type ChatThreadId = typeof FAMILY_GROUP_ID | string;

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
