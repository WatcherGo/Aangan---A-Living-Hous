import { FamilyMember, LIVING_ROOM_ID, SarvamLanguageCode } from '../types/family';
import { PlacedRoomItem } from '../types/itemCapture';
import { getScopedName } from '../services/storageScope';

const DAY_MS = 24 * 60 * 60 * 1000;
const LAST_CALLED_STORAGE_KEY_BASE = 'aangan_last_called_v1';

export const CALL_OVERDUE_DAYS = 4;
export const DEMO_STARTER_MEMORY_ID = 'demo-courtyard-frame-left';
export const DEMO_STARTER_IMAGE_PATH = '/assets/demo-courtyard-memory.png';

const DEMO_DEFAULT_OFFSETS_DAYS: Record<string, number> = {
  amma: 5,
  appa: 2,
  aarav: 0,
  diya: 4,
  dadi: 9,
};

export interface CallOpenerContent {
  starters: string[];
  openerEn: string;
  source: 'sarvam' | 'preview';
}

export function getDaysSinceCall(
  lastCalledAt?: number | null,
  now = Date.now(),
): number | null {
  if (typeof lastCalledAt !== 'number' || !Number.isFinite(lastCalledAt) || lastCalledAt <= 0) {
    return null;
  }
  const diff = Math.max(0, now - lastCalledAt);
  return Math.floor(diff / DAY_MS);
}

export function isCallOverdue(
  lastCalledAt?: number | null,
  thresholdDays = CALL_OVERDUE_DAYS,
  now = Date.now(),
): boolean {
  const days = getDaysSinceCall(lastCalledAt, now);
  if (days === null) return true;
  return days >= thresholdDays;
}

export function formatCallBadge(lastCalledAt?: number | null, now = Date.now()): string {
  const days = getDaysSinceCall(lastCalledAt, now);
  if (days === null) return 'CALL SOON';
  if (days === 0) return 'CALLED TODAY';
  if (days === 1) return '1D AGO';
  return `${days}D AGO`;
}

export function formatCallLabel(lastCalledAt?: number | null, now = Date.now()): string {
  const days = getDaysSinceCall(lastCalledAt, now);
  if (days === null) return 'Not called yet';
  if (days === 0) return 'Called today';
  if (days === 1) return 'Called yesterday';
  return `${days} days since last call`;
}

export function getMostOverdueMember(
  members: FamilyMember[],
  claimedMemberId?: string | null,
  now = Date.now(),
): { member: FamilyMember; days: number | null } | null {
  const candidates = members.filter(
    (member) => member.kind === 'human' && member.id !== claimedMemberId,
  );
  if (candidates.length === 0) return null;

  let best: { member: FamilyMember; days: number | null; score: number } | null = null;
  for (const member of candidates) {
    const days = getDaysSinceCall(member.lastCalledAt, now);
    if (!isCallOverdue(member.lastCalledAt, CALL_OVERDUE_DAYS, now)) {
      continue;
    }
    const score = days === null ? 10000 : days;
    if (!best || score > best.score) {
      best = { member, days, score };
    }
  }

  return best ? { member: best.member, days: best.days } : null;
}

export function loadLocalLastCalledMap(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(getScopedName(LAST_CALLED_STORAGE_KEY_BASE));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, number> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        clean[key] = Math.round(val);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveLocalLastCalledTimestamp(memberId: string, timestamp: number): Record<string, number> {
  const current = loadLocalLastCalledMap();
  const next = { ...current, [memberId]: Math.round(timestamp) };
  try {
    window.localStorage.setItem(getScopedName(LAST_CALLED_STORAGE_KEY_BASE), JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return next;
}

export function getDemoSeededLastCalledAt(memberId: string, now = Date.now()): number | undefined {
  const days = DEMO_DEFAULT_OFFSETS_DAYS[memberId];
  if (days === undefined) return undefined;
  return days === 0 ? now - 6 * 60 * 60 * 1000 : now - days * DAY_MS;
}

export function buildDemoStarterMemory(now = Date.now()): PlacedRoomItem {
  return {
    id: DEMO_STARTER_MEMORY_ID,
    roomId: LIVING_ROOM_ID,
    name: 'Evening Chai in the Courtyard',
    spot: 'wall',
    slotId: 'frame_left',
    pngDataUrl: DEMO_STARTER_IMAGE_PATH,
    isMemory: true,
    creatorName: 'Amma',
    canDelete: true,
    canEditVoice: false,
    story: {
      transcript:
        'Remember when we lit diyas in the courtyard and drank hot masala chai after the rain? Call me this weekend and tell me how your week went.',
      languageCode: 'en-IN',
      recordedAtIso: new Date(now - 2 * DAY_MS).toISOString(),
      recordedByName: 'Amma',
    },
    x: -2.36,
    y: 2.52,
    z: -3.1,
    createdAtIso: new Date(now - 2 * DAY_MS).toISOString(),
  };
}

const RELATION_OPENERS: Record<string, string> = {
  mother: 'Hi Amma, just calling to hear your voice and check how your day went.',
  father: 'Hi Appa, I had a few minutes free and wanted to catch up with you.',
  grandmother: 'Namaste Dadi, I was thinking about you today—how are you feeling?',
  grandfather: 'Namaste Dada, tell me what you have been up to this week.',
  sister: 'Hey! Just calling to check in—what is the latest update with you?',
  brother: 'Hey! Got five minutes to talk? Tell me how your week is going.',
};

const LANGUAGE_FALLBACK_GREETING: Partial<Record<SarvamLanguageCode, string>> = {
  'ta-IN': 'வணக்கம்! உங்களுடன் பேச வேண்டும் என்று தோன்றியது. இன்று எப்படி இருக்கிறீர்கள்?',
  'hi-IN': 'नमस्ते! बस आपकी आवाज़ सुनने का मन किया। आज आपका दिन कैसा रहा?',
  'te-IN': 'నమస్కారం! మీతో మాట్లాడాలని అనిపించింది. ఈరోజు మీరు ఎలా ఉన్నారు?',
  'kn-IN': 'ನಮಸ್ಕಾರ! ನಿಮ್ಮ ಧ್ವನಿ ಕೇಳಬೇಕೆನಿಸಿತು. ಇಂದು ನೀವು ಹೇಗಿದ್ದೀರಿ?',
  'ml-IN': 'നമസ്കാരം! നിങ്ങളോട് സംസാരിക്കാൻ തോന്നി. ഇന്ന് എങ്ങനെയുണ്ട്?',
  'bn-IN': 'নমস্কার! আপনার সাথে কথা বলতে ইচ্ছে হলো। আজ কেমন আছেন?',
  'mr-IN': 'नमस्कार! तुमचा आवाज ऐकावासा वाटला. आज तुमचा दिवस कसा गेला?',
  'gu-IN': 'નમસ્તે! તમારો અવાજ સાંભળવાનું મન થયું. આજે તમારો દિવસ કેવો રહ્યો?',
  'pa-IN': 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! ਤੁਹਾਡੇ ਨਾਲ ਗੱਲ ਕਰਨ ਦਾ ਮਨ ਕੀਤਾ। ਅੱਜ ਤੁਹਾਡਾ ਦਿਨ ਕਿਵੇਂ ਰਿਹਾ?',
  'od-IN': 'ନମସ୍କାର! ଆପଣଙ୍କ ସହ କଥା ହେବାକୁ ଇଚ୍છા ହେଲା। ଆଜି କେମିତି ଅଛନ୍ତି?',
};

export function getPreviewLocalizedGreeting(languageCode: SarvamLanguageCode): string | null {
  return LANGUAGE_FALLBACK_GREETING[languageCode] ?? null;
}

export function buildDemoCallOpener(params: {
  member: FamilyMember;
  recentMessages?: string[];
  recentMemories?: string[];
}): CallOpenerContent {
  const { member, recentMessages = [], recentMemories = [] } = params;
  const starters: string[] = [];

  const latestMsg = recentMessages.find((m) => m.trim().length > 0);
  if (latestMsg) {
    const shortMsg = latestMsg.trim().slice(0, 72);
    starters.push(`Follow up on "${shortMsg}${latestMsg.trim().length > 72 ? '…' : ''}"`);
  }

  const latestMemory = recentMemories.find((m) => m.trim().length > 0);
  if (latestMemory) {
    starters.push(`Talk about the "${latestMemory.trim().slice(0, 48)}" memory in the house`);
  }

  const days = getDaysSinceCall(member.lastCalledAt);
  if (days !== null && days >= CALL_OVERDUE_DAYS) {
    starters.push(`It has been ${days} days—ask one highlight from their week`);
  }

  const relKey = member.relation.trim().toLowerCase();
  const pool = [
    `Ask ${member.name} what they cooked or enjoyed for evening chai today`,
    `Share one small moment from your day—even a 2-minute call counts`,
    `Plan a quick Sunday time to talk again so it stays easy`,
  ];
  for (const fallback of pool) {
    if (starters.length >= 3) break;
    starters.push(fallback);
  }

  const openerEn =
    RELATION_OPENERS[relKey] ||
    `Hi ${member.name}, I was thinking of you and just wanted to hear your voice for a minute.`;

  return {
    starters: starters.slice(0, 3),
    openerEn,
    source: 'preview',
  };
}
