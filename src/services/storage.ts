import {
  COAT_ORDER,
  COLLAR_ORDER,
  DEFAULT_CUSTOMIZATION,
  EAR_ORDER,
  SIZE_ORDER,
  TAIL_ORDER,
  VOICE_ORDER,
} from '../types/customization';
import {
  AnalysisSource,
  EnergyStyle,
  IdleHabit,
  PetAppearanceParams,
  PetBehaviorProfile,
  SavedPet,
  SocialStyle,
} from '../types/pet';
import { getScopedName } from './storageScope';

const DB_NAME_BASE = 'pixelpet_db';
const DB_VERSION = 2;
const PET_STORE = 'pets';
const HABIT_STORE = 'habits';
const MAX_RECENT_HABITS = 40;

export type HabitPeriod = 'morning' | 'afternoon' | 'evening' | 'night';
export type HabitWeather = 'clear' | 'rain' | 'night';

export type HabitActionType =
  | 'feed'
  | 'play'
  | 'pet'
  | 'sleep'
  | 'walk'
  | 'bath'
  | 'lamp_toggle'
  | 'weather_toggle'
  | 'plant_rustle'
  | 'floor_tap';

export interface PetHabitEntry {
  action: HabitActionType;
  hour: number;
  period: HabitPeriod;
  weather: HabitWeather;
  lampOn: boolean;
  atMs: number;
}

export interface PetHabitHistory {
  petId: string;
  counts: Partial<Record<HabitActionType, number>>;
  hourlyActivity: number[];
  lastActionAt: Partial<Record<HabitActionType, number>>;
  recent: PetHabitEntry[];
  updatedAtMs: number;
}

const VALID_ACTIONS = new Set<string>([
  'feed',
  'play',
  'pet',
  'sleep',
  'walk',
  'bath',
  'lamp_toggle',
  'weather_toggle',
  'plant_rustle',
  'floor_tap',
]);

function createEmptyHabitHistory(petId: string): PetHabitHistory {
  return {
    petId,
    counts: {},
    hourlyActivity: new Array(24).fill(0),
    lastActionAt: {},
    recent: [],
    updatedAtMs: Date.now(),
  };
}

function sanitizeHabitHistory(petId: string, raw: unknown): PetHabitHistory {
  if (!raw || typeof raw !== 'object') return createEmptyHabitHistory(petId);
  const obj = raw as Partial<PetHabitHistory>;
  const hourly =
    Array.isArray(obj.hourlyActivity) && obj.hourlyActivity.length === 24
      ? obj.hourlyActivity.map((n) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0))
      : new Array(24).fill(0);

  const counts: Partial<Record<HabitActionType, number>> = {};
  if (obj.counts && typeof obj.counts === 'object') {
    for (const [key, val] of Object.entries(obj.counts)) {
      if (VALID_ACTIONS.has(key) && typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        counts[key as HabitActionType] = Math.floor(val);
      }
    }
  }

  const lastActionAt: Partial<Record<HabitActionType, number>> = {};
  if (obj.lastActionAt && typeof obj.lastActionAt === 'object') {
    for (const [key, val] of Object.entries(obj.lastActionAt)) {
      if (VALID_ACTIONS.has(key) && typeof val === 'number' && Number.isFinite(val) && val > 0) {
        lastActionAt[key as HabitActionType] = val;
      }
    }
  }

  const recent: PetHabitEntry[] = Array.isArray(obj.recent)
    ? obj.recent
        .filter((item): item is PetHabitEntry => {
          if (!item || typeof item !== 'object') return false;
          const e = item as Partial<PetHabitEntry>;
          return (
            typeof e.action === 'string' &&
            VALID_ACTIONS.has(e.action) &&
            typeof e.hour === 'number' &&
            e.hour >= 0 &&
            e.hour <= 23 &&
            typeof e.atMs === 'number' &&
            Number.isFinite(e.atMs)
          );
        })
        .slice(-MAX_RECENT_HABITS)
    : [];

  return {
    petId,
    counts,
    hourlyActivity: hourly,
    lastActionAt,
    recent,
    updatedAtMs: typeof obj.updatedAtMs === 'number' && Number.isFinite(obj.updatedAtMs) ? obj.updatedAtMs : Date.now(),
  };
}

const ENERGY_STYLES: readonly EnergyStyle[] = ['zoomies', 'balanced', 'chill', 'sleepy'];
const SOCIAL_STYLES: readonly SocialStyle[] = ['bold', 'curious', 'gentle', 'shy'];
const IDLE_HABITS: readonly IdleHabit[] = ['wander', 'curled_nap', 'window_watch', 'sit_alert'];
const ANALYSIS_SOURCES: readonly AnalysisSource[] = ['gemini', 'local-motion'];

function pickAllowed<T extends string>(val: unknown, list: readonly T[], fallback: T): T {
  return typeof val === 'string' && (list as readonly string[]).includes(val) ? (val as T) : fallback;
}

export function sanitizeAppearanceParams(raw: unknown): PetAppearanceParams | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<PetAppearanceParams>;
  return {
    coat: pickAllowed(obj.coat, COAT_ORDER, DEFAULT_CUSTOMIZATION.look.coat),
    ears: pickAllowed(obj.ears, EAR_ORDER, DEFAULT_CUSTOMIZATION.look.ears),
    tail: pickAllowed(obj.tail, TAIL_ORDER, DEFAULT_CUSTOMIZATION.look.tail),
    collar: pickAllowed(obj.collar, COLLAR_ORDER, DEFAULT_CUSTOMIZATION.look.collar),
    size: pickAllowed(obj.size, SIZE_ORDER, DEFAULT_CUSTOMIZATION.look.size),
    voice: pickAllowed(obj.voice, VOICE_ORDER, DEFAULT_CUSTOMIZATION.look.voice),
  };
}

export function sanitizeBehaviorProfile(raw: unknown): PetBehaviorProfile {
  const obj = raw && typeof raw === 'object' ? (raw as Partial<PetBehaviorProfile>) : {};
  const hexColors = Array.isArray(obj.coatColors)
    ? obj.coatColors
        .map((c) => (typeof c === 'string' ? c.trim().toUpperCase() : ''))
        .filter((c) => /^#[0-9A-F]{6}$/.test(c))
        .slice(0, 6)
    : [];
  const quirks = Array.isArray(obj.signatureQuirks)
    ? obj.signatureQuirks
        .map((q) =>
          typeof q === 'string'
            ? q
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9_]+/g, '_')
                .replace(/^_+|_+$/g, '')
            : '',
        )
        .filter((q) => q.length > 0)
        .slice(0, 4)
    : [];
  const rawEnergy =
    typeof obj.energyLevel === 'number' && Number.isFinite(obj.energyLevel) ? obj.energyLevel : 0.5;
  return {
    species: typeof obj.species === 'string' && obj.species.trim() ? obj.species.trim().slice(0, 64) : 'Companion dog',
    coatColors: hexColors.length > 0 ? hexColors : ['#D48A45', '#B96F31', '#F0E4CE', '#3A3530'],
    markings: typeof obj.markings === 'string' ? obj.markings.trim().slice(0, 180) : '',
    energyLevel: Math.max(0, Math.min(1, Number(rawEnergy.toFixed(2)))),
    energyStyle: pickAllowed(obj.energyStyle, ENERGY_STYLES, 'balanced'),
    socialStyle: pickAllowed(obj.socialStyle, SOCIAL_STYLES, 'curious'),
    idleHabit: pickAllowed(obj.idleHabit, IDLE_HABITS, 'wander'),
    signatureQuirks: quirks.length > 0 ? quirks : ['head_tilt', 'tail_wag'],
    personalitySummary:
      typeof obj.personalitySummary === 'string' && obj.personalitySummary.trim()
        ? obj.personalitySummary.trim().slice(0, 220)
        : 'Friendly voxel companion.',
    learnedAtIso:
      typeof obj.learnedAtIso === 'string' && obj.learnedAtIso.trim()
        ? obj.learnedAtIso
        : new Date().toISOString(),
    analysisSource:
      typeof obj.analysisSource === 'string' &&
      (ANALYSIS_SOURCES as readonly string[]).includes(obj.analysisSource)
        ? (obj.analysisSource as AnalysisSource)
        : undefined,
  };
}

export function sanitizeSavedPet(raw: unknown): SavedPet | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SavedPet>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 64) : '';
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 24) : '';
  if (!id || !name) return null;

  const spriteObj = obj.sprite && typeof obj.sprite === 'object' ? obj.sprite : undefined;
  const spriteUrl =
    typeof spriteObj?.spriteDataUrl === 'string' && spriteObj.spriteDataUrl.startsWith('data:image/')
      ? spriteObj.spriteDataUrl
      : '';

  return {
    id,
    name,
    sprite: {
      width: typeof spriteObj?.width === 'number' && spriteObj.width > 0 ? Math.floor(spriteObj.width) : 64,
      height: typeof spriteObj?.height === 'number' && spriteObj.height > 0 ? Math.floor(spriteObj.height) : 64,
      palette: Array.isArray(spriteObj?.palette)
        ? spriteObj.palette.filter((p): p is string => typeof p === 'string' && /^#[0-9A-Fa-f]{6}$/.test(p)).slice(0, 12)
        : [],
      spriteDataUrl: spriteUrl,
    },
    behavior: sanitizeBehaviorProfile(obj.behavior),
    appearance: sanitizeAppearanceParams(obj.appearance),
    createdAtIso:
      typeof obj.createdAtIso === 'string' && obj.createdAtIso.trim()
        ? obj.createdAtIso
        : new Date().toISOString(),
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = window.indexedDB.open(getScopedName(DB_NAME_BASE), DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PET_STORE)) {
        db.createObjectStore(PET_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(HABIT_STORE)) {
        db.createObjectStore(HABIT_STORE, { keyPath: 'petId' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onblocked = () => reject(new Error('IndexedDB upgrade is blocked by another open tab.'));
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

/**
 * Persists only the final pet record (name, pixel sprite data, appearance, and Behavior JSON).
 * Raw photo arrays and ephemeral video blobs are intentionally excluded.
 */
export async function savePet(pet: SavedPet): Promise<void> {
  const safePet = sanitizeSavedPet(pet);
  if (!safePet) {
    throw new Error('Cannot save invalid pet record.');
  }
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PET_STORE, 'readwrite');
    const store = tx.objectStore(PET_STORE);
    store.put(safePet);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save pet to IndexedDB.'));
    };
  });
}

export async function patchPetProfile(
  id: string,
  patch: {
    name?: string;
    behavior?: Partial<PetBehaviorProfile>;
    appearance?: Partial<PetAppearanceParams>;
  },
): Promise<SavedPet | null> {
  const safeId = id.trim().slice(0, 64);
  if (!safeId) return null;

  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PET_STORE, 'readwrite');
    const store = tx.objectStore(PET_STORE);
    const getReq = store.get(safeId);
    let updated: SavedPet | null = null;

    getReq.onsuccess = () => {
      const existing = sanitizeSavedPet(getReq.result);
      if (!existing) return;
      updated = sanitizeSavedPet({
        ...existing,
        name: typeof patch.name === 'string' && patch.name.trim() ? patch.name : existing.name,
        behavior: patch.behavior ? { ...existing.behavior, ...patch.behavior } : existing.behavior,
        appearance: patch.appearance
          ? { ...(existing.appearance ?? DEFAULT_CUSTOMIZATION.look), ...patch.appearance }
          : existing.appearance,
      });
      if (updated) {
        store.put(updated);
      }
    };

    tx.oncomplete = () => {
      db.close();
      resolve(updated);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to patch pet profile in IndexedDB.'));
    };
  });
}

export async function getSavedPets(): Promise<SavedPet[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PET_STORE, 'readonly');
    const store = tx.objectStore(PET_STORE);
    const request = store.getAll();

    request.onsuccess = () => {
      db.close();
      const rawRecords = Array.isArray(request.result) ? request.result : [];
      const records = rawRecords
        .map((r) => sanitizeSavedPet(r))
        .filter((p): p is SavedPet => p !== null);
      resolve(records);
    };
    request.onerror = () => {
      db.close();
      reject(request.error ?? new Error('Failed to read pets from IndexedDB.'));
    };
  });
}

export async function getActivePet(): Promise<SavedPet | null> {
  const pets = await getSavedPets();
  return pets.length > 0 ? pets[0] : null;
}

export async function deletePet(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([PET_STORE, HABIT_STORE], 'readwrite');
    tx.objectStore(PET_STORE).delete(id);
    tx.objectStore(HABIT_STORE).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to delete pet from IndexedDB.'));
    };
  });
}

export async function clearAllPets(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([PET_STORE, HABIT_STORE], 'readwrite');
    tx.objectStore(PET_STORE).clear();
    tx.objectStore(HABIT_STORE).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to clear pets from IndexedDB.'));
    };
  });
}

export async function getHabitHistory(petId: string): Promise<PetHabitHistory> {
  const safeId = petId.trim().slice(0, 64) || '__sandbox__';
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(HABIT_STORE, 'readonly');
    const request = tx.objectStore(HABIT_STORE).get(safeId);
    request.onsuccess = () => {
      db.close();
      resolve(sanitizeHabitHistory(safeId, request.result));
    };
    request.onerror = () => {
      db.close();
      reject(request.error ?? new Error('Failed to read habit history from IndexedDB.'));
    };
  });
}

export async function recordHabitEvent(
  petId: string,
  entry: Omit<PetHabitEntry, 'atMs' | 'hour'> & { atMs?: number; hour?: number },
): Promise<PetHabitHistory> {
  const safeId = petId.trim().slice(0, 64) || '__sandbox__';
  if (!VALID_ACTIONS.has(entry.action)) {
    throw new Error('Invalid habit action type.');
  }
  const nowMs = typeof entry.atMs === 'number' && Number.isFinite(entry.atMs) ? entry.atMs : Date.now();
  const safeHour =
    typeof entry.hour === 'number' && Number.isFinite(entry.hour)
      ? Math.max(0, Math.min(23, Math.floor(entry.hour)))
      : new Date(nowMs).getHours();

  const normalizedEntry: PetHabitEntry = {
    action: entry.action,
    hour: safeHour,
    period: entry.period,
    weather: entry.weather,
    lampOn: Boolean(entry.lampOn),
    atMs: nowMs,
  };

  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(HABIT_STORE, 'readwrite');
    const store = tx.objectStore(HABIT_STORE);
    const getReq = store.get(safeId);
    let updated: PetHabitHistory = createEmptyHabitHistory(safeId);

    getReq.onsuccess = () => {
      updated = sanitizeHabitHistory(safeId, getReq.result);
      updated.counts[normalizedEntry.action] = (updated.counts[normalizedEntry.action] ?? 0) + 1;
      updated.hourlyActivity[safeHour] = (updated.hourlyActivity[safeHour] ?? 0) + 1;
      updated.lastActionAt[normalizedEntry.action] = nowMs;
      updated.recent = [...updated.recent.slice(-(MAX_RECENT_HABITS - 1)), normalizedEntry];
      updated.updatedAtMs = nowMs;
      store.put(updated);
    };

    tx.oncomplete = () => {
      db.close();
      resolve(updated);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to record habit event in IndexedDB.'));
    };
  });
}

export async function clearHabitHistory(petId?: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(HABIT_STORE, 'readwrite');
    const store = tx.objectStore(HABIT_STORE);
    if (petId) {
      store.delete(petId.trim().slice(0, 64) || '__sandbox__');
    } else {
      store.clear();
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to clear habit history.'));
    };
  });
}

