import { FamilyMember, SarvamLanguageCode } from '../types/family';

let authTokenGetter: (() => string | null) | null = null;

export function setSarvamAuthTokenGetter(getter: (() => string | null) | null): void {
  authTokenGetter = getter;
}

function getSarvamAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = authTokenGetter?.()?.trim();
  if (!token) {
    throw new Error('Sign up to use voice');
  }
  return {
    Authorization: `Bearer ${token}`,
    ...(extra ?? {}),
  };
}

export interface TranslateAndSpeakResult {
  requestId: string;
  sourceLanguageCode: string;
  targetLanguageCode: SarvamLanguageCode;
  translatedText: string;
  audioBase64: string;
}

export interface TranscribeAudioResult {
  requestId: string;
  transcript: string;
  languageCode: string;
}

export interface DictateAudioResult {
  requestId: string;
  text: string;
  transcript: string;
  languageCode: string;
}

export type TalkOpenScreenTarget = 'home' | 'chat' | 'build' | 'family' | 'phone' | 'room';

export type AskAanganAction =
  | {
      action: 'send_message';
      recipientUnclear: false;
      threadId: string;
      recipientLabel: string;
      messageText: string;
      targetLanguageCode: SarvamLanguageCode;
      speaker: 'priya' | 'shubh';
    }
  | {
      action: 'send_message';
      recipientUnclear: true;
      requestedName?: string;
      messageText: string;
      explicitLanguageCode?: SarvamLanguageCode;
    }
  | {
      action: 'schedule_reminder';
      recipientUnclear: false;
      threadId: string;
      recipientLabel: string;
      reminderText: string;
      targetLanguageCode: SarvamLanguageCode;
      speaker: 'priya' | 'shubh';
      remindAtIso?: string;
      timeUnclear: boolean;
    }
  | {
      action: 'schedule_reminder';
      recipientUnclear: true;
      requestedName?: string;
      reminderText: string;
      explicitLanguageCode?: SarvamLanguageCode;
      remindAtIso?: string;
      timeUnclear: boolean;
    }
  | {
      action: 'call';
      recipientUnclear: false;
      memberId: string;
      recipientLabel: string;
    }
  | {
      action: 'call';
      recipientUnclear: true;
      requestedName?: string;
    }
  | {
      action: 'open_screen';
      screen: TalkOpenScreenTarget;
      recipientUnclear: boolean;
      memberId?: string;
      label?: string;
      requestedName?: string;
    }
  | {
      action: 'unknown';
      reply: string;
    };

async function readJsonSafely<T>(response: Response, fallbackError: string): Promise<T> {
  const rawText = await response.text();
  if (!rawText.trim()) {
    throw new Error(fallbackError);
  }
  try {
    return JSON.parse(rawText) as T;
  } catch {
    if (response.status === 413) {
      throw new Error('Audio clip is too large to upload. Please choose a clip under 4 MB.');
    }
    const trimmed = rawText.trimStart().toLowerCase();
    if (trimmed.startsWith('<!doctype') || trimmed.startsWith('<html')) {
      throw new Error(
        'Voice service returned an HTML page instead of JSON. Please make sure the API server is running and try again.',
      );
    }
    throw new Error(fallbackError);
  }
}

export async function translateAndSpeakMessage(params: {
  text: string;
  targetLanguageCode: SarvamLanguageCode;
  speaker: 'priya' | 'shubh';
}): Promise<TranslateAndSpeakResult> {
  const response = await fetch('/api/sarvam/translate-and-speak', {
    method: 'POST',
    headers: getSarvamAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });

  const payload = await readJsonSafely<
    Partial<TranslateAndSpeakResult> & { error?: string }
  >(response, 'Could not translate and synthesize voice with Sarvam AI.');

  if (!response.ok || !payload.translatedText || !payload.audioBase64) {
    throw new Error(
      payload.error || 'Could not translate and synthesize voice with Sarvam AI.',
    );
  }

  return {
    requestId: payload.requestId || '',
    sourceLanguageCode: payload.sourceLanguageCode || 'auto',
    targetLanguageCode: (payload.targetLanguageCode as SarvamLanguageCode) || params.targetLanguageCode,
    translatedText: payload.translatedText,
    audioBase64: payload.audioBase64,
  };
}

function getAudioFilename(audioBlob: Blob): string {
  const mime = (audioBlob.type || '').toLowerCase();
  if (mime.includes('wav')) return 'voice-note.wav';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'voice-note.mp3';
  if (mime.includes('mp4') || mime.includes('m4a')) return 'voice-note.m4a';
  if (mime.includes('aac')) return 'voice-note.aac';
  if (mime.includes('ogg')) return 'voice-note.ogg';
  if (mime.includes('opus')) return 'voice-note.opus';
  if (mime.includes('flac')) return 'voice-note.flac';
  if (mime.includes('webm')) return 'voice-note.webm';

  if (typeof File !== 'undefined' && audioBlob instanceof File && audioBlob.name) {
    const match = audioBlob.name.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
    const ext = match?.[1];
    if (
      ext &&
      ['wav', 'mp3', 'm4a', 'mp4', 'aac', 'ogg', 'opus', 'flac', 'webm'].includes(ext)
    ) {
      return `voice-note.${ext}`;
    }
  }
  return 'voice-note.webm';
}

export async function transcribeAudioClip(audioBlob: Blob): Promise<TranscribeAudioResult> {
  const formData = new FormData();
  formData.append('audio', audioBlob, getAudioFilename(audioBlob));

  const response = await fetch('/api/sarvam/transcribe', {
    method: 'POST',
    headers: getSarvamAuthHeaders(),
    body: formData,
  });

  const payload = await readJsonSafely<
    Partial<TranscribeAudioResult> & { error?: string }
  >(response, 'Could not transcribe audio clip with Sarvam Saaras.');

  if (!response.ok || !payload.transcript) {
    throw new Error(payload.error || 'Could not transcribe audio clip with Sarvam Saaras.');
  }

  return {
    requestId: payload.requestId || '',
    transcript: payload.transcript,
    languageCode: payload.languageCode || 'unknown',
  };
}

export async function dictateAudioClip(
  audioBlob: Blob,
  vocabulary: string[] = [],
): Promise<DictateAudioResult> {
  const formData = new FormData();
  formData.append('audio', audioBlob, getAudioFilename(audioBlob));
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of vocabulary) {
    const word = raw.trim();
    if (!word) continue;
    const key = word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(word);
    if (names.length >= 50) break;
  }
  if (names.length > 0) {
    formData.append('vocabulary', JSON.stringify(names));
  }

  const response = await fetch('/api/sarvam/dictate', {
    method: 'POST',
    headers: getSarvamAuthHeaders(),
    body: formData,
  });

  const payload = await readJsonSafely<
    Partial<DictateAudioResult> & { error?: string }
  >(response, 'Could not transcribe speech with Sarvam Dictate.');

  if (!response.ok || !payload.text) {
    throw new Error(payload.error || 'Could not transcribe speech with Sarvam Dictate.');
  }

  return {
    requestId: payload.requestId || '',
    text: payload.text,
    transcript: payload.transcript || payload.text,
    languageCode: payload.languageCode || 'auto',
  };
}

function formatLocalIsoWithOffset(date: Date): { localDateTime: string; utcOffset: string } {
  const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0');
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const hours = pad(offsetMinutes / 60);
  const mins = pad(offsetMinutes % 60);
  const utcOffset = `${sign}${hours}:${mins}`;
  const localDateTime = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${utcOffset}`;
  return { localDateTime, utcOffset };
}

export async function askAanganPlan(
  prompt: string,
  members: FamilyMember[],
  options?: { callerMemberId?: string | null },
): Promise<AskAanganAction> {
  const now = new Date();
  const { localDateTime, utcOffset } = formatLocalIsoWithOffset(now);
  const timeZone =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      : 'UTC';
  const response = await fetch('/api/sarvam/ask-aangan', {
    method: 'POST',
    headers: getSarvamAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      prompt,
      nowIso: now.toISOString(),
      localDateTime,
      utcOffset,
      timeZone,
      ...(options?.callerMemberId ? { callerMemberId: options.callerMemberId } : {}),
      members: members.map((m) => ({
        id: m.id,
        name: m.name,
        relation: m.relation,
        defaultLanguageCode: m.defaultLanguageCode,
        voiceSpeaker: m.voiceSpeaker,
      })),
    }),
  });

  const payload = await readJsonSafely<
    Partial<AskAanganAction> & { error?: string }
  >(response, 'Could not process Talk request.');

  if (!response.ok || !payload.action) {
    throw new Error(payload.error || 'Could not process Talk request.');
  }

  if (payload.action === 'send_message' && typeof payload.messageText === 'string') {
    if (payload.recipientUnclear === true) {
      return payload as AskAanganAction;
    }
    if (payload.recipientUnclear === false && payload.threadId) {
      return payload as AskAanganAction;
    }
  }

  if (payload.action === 'schedule_reminder' && typeof payload.reminderText === 'string') {
    if (payload.recipientUnclear === true) {
      return payload as AskAanganAction;
    }
    if (payload.recipientUnclear === false && payload.threadId) {
      return payload as AskAanganAction;
    }
  }

  if (payload.action === 'call') {
    if (payload.recipientUnclear === true) {
      return payload as AskAanganAction;
    }
    if (payload.recipientUnclear === false && payload.memberId) {
      return payload as AskAanganAction;
    }
  }

  if (payload.action === 'open_screen' && typeof payload.screen === 'string') {
    return payload as AskAanganAction;
  }

  if (payload.action === 'unknown' && typeof payload.reply === 'string') {
    return payload as AskAanganAction;
  }

  throw new Error('Talk returned an incomplete action.');
}

export interface CallOpenerResult {
  starters: string[];
  openerEn: string;
}

export async function generateCallOpener(params: {
  memberName: string;
  relation: string;
  targetLanguageCode: SarvamLanguageCode;
  recentMessages?: string[];
  recentMemories?: string[];
  lastCalledDaysAgo?: number | null;
}): Promise<CallOpenerResult> {
  const response = await fetch('/api/sarvam/call-opener', {
    method: 'POST',
    headers: getSarvamAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });

  const payload = await readJsonSafely<Partial<CallOpenerResult> & { error?: string }>(
    response,
    'Could not generate call starters with Sarvam AI.',
  );

  if (
    !response.ok ||
    !Array.isArray(payload.starters) ||
    payload.starters.length === 0 ||
    typeof payload.openerEn !== 'string' ||
    !payload.openerEn.trim()
  ) {
    throw new Error(payload.error || 'Could not generate call starters with Sarvam AI.');
  }

  return {
    starters: payload.starters
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, 3),
    openerEn: payload.openerEn.trim(),
  };
}
