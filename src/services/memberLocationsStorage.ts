import { clampToOpenFloor } from '../components/sandbox/voxel/voxelRoomBounds';
import {
  DEFAULT_CHARACTER_SPOT,
  FamilyMember,
  LIVING_ROOM_ID,
  MemberLocation,
} from '../types/family';
import { getScopedName } from './storageScope';

const LOCATIONS_KEY_BASE = 'aangan_member_locations_v1';
const DEMO_CLAIMED_KEY_BASE = 'aangan_demo_claimed_member_v1';

export type StoredLocationsMap = Record<
  string,
  { roomId: string; x: number; z: number }
>;

function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function getLocalMemberLocationsMap(): StoredLocationsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(getScopedName(LOCATIONS_KEY_BASE));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const clean: StoredLocationsMap = {};
    for (const [memberId, entry] of Object.entries(parsed)) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Partial<{ roomId: unknown; x: unknown; z: unknown }>;
      if (
        typeof obj.roomId === 'string' &&
        typeof obj.x === 'number' &&
        Number.isFinite(obj.x) &&
        typeof obj.z === 'number' &&
        Number.isFinite(obj.z)
      ) {
        const roomId = obj.roomId.trim().slice(0, 48);
        if (!roomId || roomId === 'pet') continue;
        const clamped = clampToOpenFloor(obj.x, obj.z, roomId === LIVING_ROOM_ID);
        clean[memberId] = {
          roomId,
          x: roundCoord(clamped.x),
          z: roundCoord(clamped.z),
        };
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function writeLocalMemberLocationsMap(map: StoredLocationsMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getScopedName(LOCATIONS_KEY_BASE),
      JSON.stringify(map),
    );
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function resolveMemberLocations(
  members: FamilyMember[],
  storedMap: StoredLocationsMap,
): MemberLocation[] {
  const validIds = new Set(members.map((m) => m.id));
  return members.map((member) => {
    const saved = storedMap[member.id];
    const roomValid =
      saved && (saved.roomId === LIVING_ROOM_ID || validIds.has(saved.roomId));
    if (saved && roomValid) {
      const clamped = clampToOpenFloor(
        saved.x,
        saved.z,
        saved.roomId === LIVING_ROOM_ID,
      );
      return {
        memberId: member.id,
        roomId: saved.roomId,
        x: roundCoord(clamped.x),
        z: roundCoord(clamped.z),
      };
    }
    return {
      memberId: member.id,
      roomId: member.id,
      x: DEFAULT_CHARACTER_SPOT.x,
      z: DEFAULT_CHARACTER_SPOT.z,
    };
  });
}

export function saveLocalMemberLocation(
  memberId: string,
  roomId: string,
  x: number,
  z: number,
  members: FamilyMember[],
): StoredLocationsMap {
  const validIds = new Set(members.map((m) => m.id));
  if (!validIds.has(memberId)) {
    throw new Error('Member not found.');
  }
  const targetRoomId = roomId.trim().slice(0, 48);
  if (
    !targetRoomId ||
    targetRoomId === 'pet' ||
    (targetRoomId !== LIVING_ROOM_ID && !validIds.has(targetRoomId))
  ) {
    throw new Error('Target room not found.');
  }
  const safeX = Number.isFinite(x) ? x : DEFAULT_CHARACTER_SPOT.x;
  const safeZ = Number.isFinite(z) ? z : DEFAULT_CHARACTER_SPOT.z;
  const clamped = clampToOpenFloor(safeX, safeZ, targetRoomId === LIVING_ROOM_ID);

  const next: StoredLocationsMap = {
    ...getLocalMemberLocationsMap(),
    [memberId]: {
      roomId: targetRoomId,
      x: roundCoord(clamped.x),
      z: roundCoord(clamped.z),
    },
  };
  writeLocalMemberLocationsMap(next);
  return next;
}

export function deleteLocalMemberLocation(memberId: string): StoredLocationsMap {
  const current = getLocalMemberLocationsMap();
  const next: StoredLocationsMap = {};
  for (const [id, entry] of Object.entries(current)) {
    if (id === memberId) continue;
    if (entry.roomId === memberId) {
      next[id] = {
        roomId: id,
        x: DEFAULT_CHARACTER_SPOT.x,
        z: DEFAULT_CHARACTER_SPOT.z,
      };
    } else {
      next[id] = entry;
    }
  }
  writeLocalMemberLocationsMap(next);
  return next;
}

export function setLocalDemoClaimedMemberId(memberId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const key = getScopedName(DEMO_CLAIMED_KEY_BASE);
    if (memberId && memberId.trim()) {
      window.localStorage.setItem(key, memberId.trim().slice(0, 48));
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getLocalDemoClaimedMemberId(members: FamilyMember[]): string | null {
  if (members.length === 0) return null;
  const preferredDefault =
    members.find((m) => m.id === 'aarav')?.id ?? members[0].id;
  if (typeof window === 'undefined') return preferredDefault;
  try {
    const saved = window.localStorage.getItem(getScopedName(DEMO_CLAIMED_KEY_BASE));
    if (saved && members.some((m) => m.id === saved)) {
      return saved;
    }
    window.localStorage.setItem(getScopedName(DEMO_CLAIMED_KEY_BASE), preferredDefault);
    return preferredDefault;
  } catch {
    return preferredDefault;
  }
}
