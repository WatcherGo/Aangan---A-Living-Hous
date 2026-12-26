export type ItemSpot = 'wall' | 'table' | 'floor' | 'shelf';

export const ITEM_SPOTS: readonly ItemSpot[] = ['wall', 'table', 'floor', 'shelf'];

export type PolygonPoint = [number, number]; // [y, x] normalized 0..1000 relative to full image

export interface ItemCutoutResponse {
  itemName: string;
  spot: ItemSpot;
  box2d: [number, number, number, number] | null;
  polygon: PolygonPoint[] | null;
  maskError?: string;
}

export interface CropRect {
  x: number; // 0..1
  y: number; // 0..1
  width: number; // 0..1
  height: number; // 0..1
}

export interface CutoutPreviewImage {
  dataUrl: string;
  width: number;
  height: number;
  source: 'polygon' | 'manual-crop';
}

export interface PlacedRoomItem {
  id: string;
  roomId: string;
  name: string;
  spot: ItemSpot;
  pngDataUrl: string;
  x: number;
  y: number;
  z: number;
  createdAtIso: string;
}

export interface PendingItemPlacement {
  roomId: string;
  name: string;
  spot: ItemSpot;
  pngDataUrl: string;
}
