import {
  DRESS_COLORS,
  FamilyMember,
  HAIR_COLORS,
  HumanAppearanceTraits,
  RoomColorOverrides,
  SAMPLE_FAMILY_MEMBERS,
  SARVAM_LANGUAGES,
  SarvamLanguageCode,
  SKIN_TONES,
} from '../types/family';
import { getScopedName } from './storageScope';

const DB_NAME_BASE = 'aangan_family_db';
const DB_VERSION = 1;
const STORE_NAME = 'members';
const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

export interface RoomThemePreset {
  id: string;
  label: string;
  badgeColor: string;
  roomColors: RoomColorOverrides;
}

export const ROOM_THEME_PRESETS: RoomThemePreset[] = [
  {
    id: 'saffron',
    label: 'Saffron',
    badgeColor: '#D9822B',
    roomColors: {
      wall: '#F2E5C6',
      wallCap: '#DDD0AE',
      rugBorder: '#9A2E22',
      rugCenter: '#D9822B',
      rugSolid: '#C97B2A',
      rugCheckerAlt: '#9A2E22',
    },
  },
  {
    id: 'blue',
    label: 'River',
    badgeColor: '#3D6B8E',
    roomColors: {
      wall: '#D0DCE5',
      wallCap: '#B8C7D3',
      rugBorder: '#26435C',
      rugCenter: '#4E7B9C',
      rugSolid: '#3D6B8E',
      rugCheckerAlt: '#26435C',
    },
  },
  {
    id: 'sage',
    label: 'Sage',
    badgeColor: '#4D9B8E',
    roomColors: {
      wall: '#CEE0D1',
      wallCap: '#B5CBB8',
      rugBorder: '#2A635C',
      rugCenter: '#5A9E93',
      rugSolid: '#4D9B8E',
      rugCheckerAlt: '#2A635C',
    },
  },
  {
    id: 'rose',
    label: 'Rose',
    badgeColor: '#C65A45',
    roomColors: {
      wall: '#F0D4C8',
      wallCap: '#DBBCAF',
      rugBorder: '#7D3B56',
      rugCenter: '#C46F84',
      rugSolid: '#A8556B',
      rugCheckerAlt: '#7D3B56',
    },
  },
  {
    id: 'olive',
    label: 'Olive',
    badgeColor: '#B58939',
    roomColors: {
      wall: '#E6DCC8',
      wallCap: '#D0C4AC',
      rugBorder: '#5B673D',
      rugCenter: '#B58939',
      rugSolid: '#7B8451',
      rugCheckerAlt: '#5B673D',
    },
  },
  {
    id: 'plum',
    label: 'Plum',
    badgeColor: '#7A4972',
    roomColors: {
      wall: '#E4D8E3',
      wallCap: '#CEBECD',
      rugBorder: '#4B2846',
      rugCenter: '#8F5B87',
      rugSolid: '#7A4972',
      rugCheckerAlt: '#4B2846',
    },
  },
];

const VALID_LANG_CODES = new Set<string>(SARVAM_LANGUAGES.map((l) => l.code));

function sanitizeHex(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().toUpperCase();
  return HEX_RE.test(trimmed) ? trimmed : fallback;
}

function sanitizeRoomColors(raw: unknown): RoomColorOverrides | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<RoomColorOverrides>;
  const base = ROOM_THEME_PRESETS[0].roomColors;
  return {
    wall: sanitizeHex(obj.wall, base.wall),
    wallCap: sanitizeHex(obj.wallCap, base.wallCap),
    rugBorder: sanitizeHex(obj.rugBorder, base.rugBorder),
    rugCenter: sanitizeHex(obj.rugCenter, base.rugCenter),
    rugSolid: sanitizeHex(obj.rugSolid, base.rugSolid),
    rugCheckerAlt: sanitizeHex(obj.rugCheckerAlt, base.rugCheckerAlt),
  };
}

export function sanitizeFamilyMember(raw: unknown): FamilyMember | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<FamilyMember>;
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 48) : '';
  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 32) : '';
  const relation = typeof obj.relation === 'string' ? obj.relation.trim().slice(0, 32) : '';
  if (!id || !name || !relation) return null;

  const lang =
    typeof obj.defaultLanguageCode === 'string' && VALID_LANG_CODES.has(obj.defaultLanguageCode)
      ? (obj.defaultLanguageCode as SarvamLanguageCode)
      : 'en-IN';

  const voiceSpeaker = obj.voiceSpeaker === 'priya' ? 'priya' : 'shubh';

  const lastCalledAt =
    typeof obj.lastCalledAt === 'number' && Number.isFinite(obj.lastCalledAt) && obj.lastCalledAt > 0
      ? Math.round(obj.lastCalledAt)
      : undefined;

  return {
    id,
    name,
    relation,
    badgeColor: sanitizeHex(obj.badgeColor, ROOM_THEME_PRESETS[0].badgeColor),
    kind: 'human',
    defaultLanguageCode: lang,
    voiceSpeaker,
    roomColors: sanitizeRoomColors(obj.roomColors) ?? ROOM_THEME_PRESETS[0].roomColors,
    ...(lastCalledAt !== undefined ? { lastCalledAt } : {}),
  };
}

export function suggestTraitsForMember(
  member: Pick<FamilyMember, 'relation' | 'voiceSpeaker' | 'badgeColor'>,
): HumanAppearanceTraits {
  const rel = member.relation.toLowerCase();
  const isWoman =
    member.voiceSpeaker === 'priya' ||
    /(mother|mom|amma|aai|maa|sister|didi|daughter|grandmother|dadi|nani|aunt|wife|bhabhi)/.test(rel);
  const isElder = /(grandmother|grandfather|dadi|nani|dada|nana|elder)/.test(rel);
  const isShort = isElder || /(child|kid|son|daughter|sister|nephew|niece)/.test(rel);

  const hairColor = isElder ? HAIR_COLORS[3] : HAIR_COLORS[0];
  const skinTone = SKIN_TONES[1];
  const dressColor =
    DRESS_COLORS.find((c) => c.toUpperCase() === member.badgeColor.toUpperCase()) ??
    (isWoman ? DRESS_COLORS[0] : DRESS_COLORS[1]);

  if (isWoman) {
    return {
      gender: 'woman',
      height: isShort ? 'short' : 'medium',
      faceShape: isElder ? 'round' : 'oval',
      hairStyle: isElder ? 'bun' : 'long',
      hairColor,
      skinTone,
      outfitStyle: /(sister|didi|daughter|niece|child)/.test(rel) ? 'kurti' : 'saree',
      dressColor,
    };
  }

  return {
    gender: 'man',
    height: isShort ? 'short' : /(father|dad|appa|papa|brother)/.test(rel) ? 'tall' : 'medium',
    faceShape: /(father|dad|appa|papa|grandfather|dada|nana)/.test(rel) ? 'square' : 'oval',
    hairStyle: 'short',
    hairColor,
    skinTone,
    outfitStyle: /(father|dad|appa|papa|grandfather|dada|nana|uncle)/.test(rel) ? 'kurta' : 'shirt-pants',
    dressColor,
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }
    const req = window.indexedDB.open(getScopedName(DB_NAME_BASE), DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open family store.'));
    req.onblocked = () => reject(new Error('Family store upgrade is blocked.'));
  });
}

const SEED_FLAG_KEY_BASE = 'aangan_family_seeded_v1';
const ONBOARDING_DONE_KEY_BASE = 'aangan_onboarding_done_v1';

export function hasCompletedOnboarding(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      window.localStorage.getItem(getScopedName(ONBOARDING_DONE_KEY_BASE)) === '1'
    );
  } catch {
    return false;
  }
}

export function markOnboardingCompleted(): void {
  try {
    window.localStorage.setItem(getScopedName(ONBOARDING_DONE_KEY_BASE), '1');
  } catch {
    // Ignore storage errors
  }
}

export async function getFamilyMembers(): Promise<FamilyMember[]> {
  const db = await openDatabase();
  const rows = await new Promise<FamilyMember[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      db.close();
      const raw = Array.isArray(req.result) ? req.result : [];
      const clean: FamilyMember[] = [];
      for (const item of raw) {
        const sanitized = sanitizeFamilyMember(item);
        if (sanitized) clean.push(sanitized);
      }
      resolve(clean);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to read family members.'));
    };
  });

  if (rows.length > 0) {
    try {
      window.localStorage.setItem(getScopedName(SEED_FLAG_KEY_BASE), '1');
    } catch {
      // Ignore storage errors
    }
    return rows;
  }

  let alreadySeeded = false;
  try {
    alreadySeeded = window.localStorage.getItem(getScopedName(SEED_FLAG_KEY_BASE)) === '1';
  } catch {
    alreadySeeded = false;
  }
  if (alreadySeeded || !hasCompletedOnboarding()) {
    return [];
  }

  return seedSampleFamilyMembers();
}

export async function replaceAllFamilyMembers(members: FamilyMember[]): Promise<FamilyMember[]> {
  const cleanList: FamilyMember[] = [];
  for (const item of members) {
    const clean = sanitizeFamilyMember(item);
    if (clean) cleanList.push(clean);
  }
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    for (const member of cleanList) {
      store.put(member);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save family members.'));
    };
  });
  try {
    window.localStorage.setItem(getScopedName(SEED_FLAG_KEY_BASE), '1');
  } catch {
    // Ignore storage errors
  }
  return cleanList;
}

export async function seedSampleFamilyMembers(): Promise<FamilyMember[]> {
  return replaceAllFamilyMembers(SAMPLE_FAMILY_MEMBERS);
}

export async function saveFamilyMember(member: FamilyMember): Promise<FamilyMember> {
  const clean = sanitizeFamilyMember(member);
  if (!clean) {
    throw new Error('Please enter a valid name and relation.');
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(clean);
    tx.oncomplete = () => {
      db.close();
      resolve(clean);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save family member.'));
    };
  });
}

export async function deleteFamilyMember(memberId: string): Promise<void> {
  const cleanId = memberId.trim().slice(0, 48);
  if (!cleanId) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(cleanId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to delete family member.'));
    };
  });
}
