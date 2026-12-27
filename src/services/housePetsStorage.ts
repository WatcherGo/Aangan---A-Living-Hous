import {
  COAT_ORDER,
  COLLAR_ORDER,
  DEFAULT_CUSTOMIZATION,
  EAR_ORDER,
  SIZE_ORDER,
  TAIL_ORDER,
} from '../types/customization';
import {
  DEFAULT_HOUSE_PET,
  HousePet,
  HousePetLook,
  MAX_HOUSE_PETS,
  PetSpecies,
} from '../types/pet';
import { getScopedName } from './storageScope';

const STORAGE_KEY_BASE = 'aangan_house_pets_v1';

const isIn = <T extends string>(val: unknown, list: readonly T[]): val is T =>
  typeof val === 'string' && (list as readonly string[]).includes(val);

export const DEFAULT_HOUSE_PET_LOOK: HousePetLook = {
  coat: DEFAULT_CUSTOMIZATION.look.coat,
  ears: DEFAULT_CUSTOMIZATION.look.ears,
  tail: DEFAULT_CUSTOMIZATION.look.tail,
  collar: DEFAULT_CUSTOMIZATION.look.collar,
  size: DEFAULT_CUSTOMIZATION.look.size,
};

export function sanitizeHousePetLook(raw: unknown): HousePetLook {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<HousePetLook>;
  return {
    coat: isIn(input.coat, COAT_ORDER) ? input.coat : DEFAULT_HOUSE_PET_LOOK.coat,
    ears: isIn(input.ears, EAR_ORDER) ? input.ears : DEFAULT_HOUSE_PET_LOOK.ears,
    tail: isIn(input.tail, TAIL_ORDER) ? input.tail : DEFAULT_HOUSE_PET_LOOK.tail,
    collar: isIn(input.collar, COLLAR_ORDER) ? input.collar : DEFAULT_HOUSE_PET_LOOK.collar,
    size: isIn(input.size, SIZE_ORDER) ? input.size : DEFAULT_HOUSE_PET_LOOK.size,
  };
}

export function sanitizeHousePet(raw: unknown): HousePet | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<HousePet>;
  const id = typeof candidate.id === 'string' ? candidate.id.trim().slice(0, 48) : '';
  if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) return null;

  const name = typeof candidate.name === 'string' ? candidate.name.trim().slice(0, 24) : '';
  if (!name) return null;

  const species: PetSpecies = candidate.species === 'cat' ? 'cat' : 'dog';

  return {
    id,
    name,
    species,
    look: sanitizeHousePetLook(candidate.look),
  };
}

function writeLocalHousePets(pets: HousePet[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getScopedName(STORAGE_KEY_BASE),
      JSON.stringify(pets.slice(0, MAX_HOUSE_PETS)),
    );
  } catch {
    // Ignore storage quota or private browsing errors cleanly
  }
}

export function getLocalHousePets(): HousePet[] {
  if (typeof window === 'undefined') return [DEFAULT_HOUSE_PET];
  try {
    const raw = window.localStorage.getItem(getScopedName(STORAGE_KEY_BASE));
    if (raw === null) {
      const initial = [DEFAULT_HOUSE_PET];
      writeLocalHousePets(initial);
      return initial;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const clean: HousePet[] = [];
    for (const entry of parsed) {
      const sanitized = sanitizeHousePet(entry);
      if (!sanitized || seen.has(sanitized.id)) continue;
      seen.add(sanitized.id);
      clean.push(sanitized);
      if (clean.length >= MAX_HOUSE_PETS) break;
    }
    return clean;
  } catch {
    return [];
  }
}

export function upsertLocalHousePet(pet: HousePet): HousePet[] {
  const sanitized = sanitizeHousePet(pet);
  if (!sanitized) {
    throw new Error('Enter a valid pet name.');
  }

  const current = getLocalHousePets();
  const exists = current.some((entry) => entry.id === sanitized.id);

  let next: HousePet[];
  if (exists) {
    next = current.map((entry) => (entry.id === sanitized.id ? sanitized : entry));
  } else {
    if (current.length >= MAX_HOUSE_PETS) {
      throw new Error(`You can add up to ${MAX_HOUSE_PETS} pets per house.`);
    }
    next = [...current, sanitized];
  }

  writeLocalHousePets(next);
  return next;
}

export function deleteLocalHousePet(petId: string): HousePet[] {
  const cleanId = petId.trim();
  const current = getLocalHousePets();
  const next = current.filter((entry) => entry.id !== cleanId);
  writeLocalHousePets(next);
  return next;
}
