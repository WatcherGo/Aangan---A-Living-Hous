import { ITEM_SPOTS, ItemSpot, PlacedRoomItem } from '../types/itemCapture';

const DB_NAME = 'aangan_items_db';
const DB_VERSION = 1;
const STORE_NAME = 'placed_items';

function isValidSpot(val: unknown): val is ItemSpot {
  return typeof val === 'string' && (ITEM_SPOTS as readonly string[]).includes(val);
}

function sanitizePlacedItem(raw: unknown): PlacedRoomItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<PlacedRoomItem>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 64) : '';
  const roomId =
    typeof obj.roomId === 'string' && obj.roomId.trim() ? obj.roomId.trim().slice(0, 48) : '';
  const pngDataUrl =
    typeof obj.pngDataUrl === 'string' && obj.pngDataUrl.startsWith('data:image/')
      ? obj.pngDataUrl
      : '';
  if (!id || !roomId || !pngDataUrl) return null;

  const num = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;

  return {
    id,
    roomId,
    name:
      typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim().slice(0, 48)
        : 'Room item',
    spot: isValidSpot(obj.spot) ? obj.spot : 'floor',
    pngDataUrl,
    x: num(obj.x, 0),
    y: num(obj.y, 0.04),
    z: num(obj.z, 0),
    createdAtIso:
      typeof obj.createdAtIso === 'string' && obj.createdAtIso.trim()
        ? obj.createdAtIso
        : new Date().toISOString(),
  };
}

function openItemsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onblocked = () =>
      reject(new Error('IndexedDB upgrade is blocked by another open tab.'));
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open items database.'));
  });
}

export async function getPlacedItems(): Promise<PlacedRoomItem[]> {
  const db = await openItemsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => {
      db.close();
      const raw = Array.isArray(request.result) ? request.result : [];
      const items = raw
        .map((entry) => sanitizePlacedItem(entry))
        .filter((item): item is PlacedRoomItem => item !== null)
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      resolve(items);
    };
    request.onerror = () => {
      db.close();
      reject(request.error ?? new Error('Failed to read saved items.'));
    };
  });
}

export async function savePlacedItem(item: PlacedRoomItem): Promise<void> {
  const safe = sanitizePlacedItem(item);
  if (!safe) {
    throw new Error('Cannot save invalid room item.');
  }
  const db = await openItemsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(safe);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save room item.'));
    };
  });
}

export async function deletePlacedItem(id: string): Promise<void> {
  const safeId = id.trim().slice(0, 64);
  if (!safeId) return;
  const db = await openItemsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(safeId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to delete room item.'));
    };
  });
}
