import {
  DEFAULT_HUMAN_TRAITS,
  DRESS_COLORS,
  FACE_SHAPES,
  FaceShape,
  GENDERS,
  Gender,
  HAIR_COLORS,
  HAIR_STYLES,
  HairStyle,
  HEIGHT_STYLES,
  HeightStyle,
  HumanAppearanceTraits,
  MAN_OUTFIT_STYLES,
  OUTFIT_STYLES,
  OutfitStyle,
  SavedHumanAvatar,
  SKIN_TONES,
  WOMAN_OUTFIT_STYLES,
} from '../types/family';
import { getScopedName } from './storageScope';

const DB_NAME_BASE = 'aangan_humans_db';
const DB_VERSION = 2;
const STORE_NAME = 'avatars';
const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

function pickHex(raw: unknown, allowed: readonly string[], fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().toUpperCase();
  if ((allowed as readonly string[]).includes(trimmed)) return trimmed;
  return HEX_RE.test(trimmed) ? trimmed : fallback;
}

function pickEnum<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  if (typeof raw === 'string' && (allowed as readonly string[]).includes(raw)) {
    return raw as T;
  }
  return fallback;
}

function normalizeHairStyle(raw: unknown): HairStyle {
  if (raw === 'curly' || raw === 'bald') return 'short';
  return pickEnum<HairStyle>(raw, HAIR_STYLES, DEFAULT_HUMAN_TRAITS.hairStyle);
}

function normalizeHeight(raw: unknown): HeightStyle {
  if (raw === 'child') return 'short';
  return pickEnum<HeightStyle>(raw, HEIGHT_STYLES, DEFAULT_HUMAN_TRAITS.height);
}

function normalizeOutfitForGender(raw: unknown, gender: Gender): OutfitStyle {
  const mapped =
    raw === 'casual' ? 'shirt-pants' : raw === 'dress' ? 'kurti' : raw;
  const candidate = pickEnum<OutfitStyle>(
    mapped,
    OUTFIT_STYLES,
    gender === 'woman' ? 'saree' : 'kurta',
  );
  if (gender === 'woman' && !(WOMAN_OUTFIT_STYLES as readonly string[]).includes(candidate)) {
    return 'saree';
  }
  if (gender === 'man' && !(MAN_OUTFIT_STYLES as readonly string[]).includes(candidate)) {
    return 'kurta';
  }
  return candidate;
}

export function sanitizeHumanTraits(raw: unknown): HumanAppearanceTraits {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_HUMAN_TRAITS };
  }
  const obj = raw as Record<string, unknown>;
  const rawOutfit = obj.outfitStyle;
  const inferredGender: Gender =
    obj.gender === 'man' || obj.gender === 'woman'
      ? obj.gender
      : rawOutfit === 'kurta' || rawOutfit === 'casual' || rawOutfit === 'shirt-pants'
        ? 'man'
        : DEFAULT_HUMAN_TRAITS.gender;

  const gender = pickEnum<Gender>(inferredGender, GENDERS, DEFAULT_HUMAN_TRAITS.gender);

  return {
    gender,
    height: normalizeHeight(obj.height),
    faceShape: pickEnum<FaceShape>(obj.faceShape, FACE_SHAPES, DEFAULT_HUMAN_TRAITS.faceShape),
    hairStyle: normalizeHairStyle(obj.hairStyle),
    hairColor: pickHex(obj.hairColor, HAIR_COLORS, DEFAULT_HUMAN_TRAITS.hairColor),
    skinTone: pickHex(obj.skinTone, SKIN_TONES, DEFAULT_HUMAN_TRAITS.skinTone),
    outfitStyle: normalizeOutfitForGender(obj.outfitStyle, gender),
    dressColor: pickHex(
      obj.dressColor ?? obj.shirtColor,
      DRESS_COLORS,
      DEFAULT_HUMAN_TRAITS.dressColor,
    ),
  };
}

function sanitizeAvatarRecord(raw: unknown): SavedHumanAvatar | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SavedHumanAvatar>;
  const memberId =
    typeof obj.memberId === 'string' && obj.memberId.trim()
      ? obj.memberId.trim().slice(0, 48)
      : '';
  if (!memberId) return null;
  return {
    memberId,
    traits: sanitizeHumanTraits(obj.traits),
    updatedAtIso:
      typeof obj.updatedAtIso === 'string' && obj.updatedAtIso.trim()
        ? obj.updatedAtIso
        : new Date().toISOString(),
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
        db.createObjectStore(STORE_NAME, { keyPath: 'memberId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open avatars store.'));
    req.onblocked = () => reject(new Error('Avatars store upgrade is blocked.'));
  });
}

export async function getAllHumanAvatars(): Promise<Record<string, HumanAppearanceTraits>> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      db.close();
      const map: Record<string, HumanAppearanceTraits> = {};
      const rows = Array.isArray(req.result) ? req.result : [];
      for (const row of rows) {
        const clean = sanitizeAvatarRecord(row);
        if (clean) {
          map[clean.memberId] = clean.traits;
        }
      }
      resolve(map);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to read avatars from IndexedDB.'));
    };
  });
}

export async function saveHumanAvatar(
  memberId: string,
  traits: HumanAppearanceTraits,
): Promise<SavedHumanAvatar> {
  const cleanId = memberId.trim().slice(0, 48);
  if (!cleanId) {
    throw new Error('Invalid family member ID.');
  }
  const record: SavedHumanAvatar = {
    memberId: cleanId,
    traits: sanitizeHumanTraits(traits),
    updatedAtIso: new Date().toISOString(),
  };
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save avatar traits.'));
    };
  });
}

export async function deleteHumanAvatar(memberId: string): Promise<void> {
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
      reject(tx.error ?? new Error('Failed to delete avatar traits.'));
    };
  });
}
