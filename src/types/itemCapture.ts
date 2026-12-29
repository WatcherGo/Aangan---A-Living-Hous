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

export type VoxelPartShape = 'box' | 'cylinder';

export interface VoxelModelPart {
  shape: VoxelPartShape;
  position: [number, number, number];
  size: [number, number, number];
  rotation: [number, number, number]; // degrees
  color: string; // #RRGGBB
}

export interface ItemModelResponse {
  itemName: string;
  spot: ItemSpot;
  parts: VoxelModelPart[];
}

export type FrameSlotId = 'frame_left' | 'frame_right';

export type ShelfObjectKind =
  | 'trophy'
  | 'radio'
  | 'books'
  | 'diya'
  | 'vase'
  | 'chai'
  | 'clock'
  | 'plant'
  | 'tray';

export interface ItemVoiceStory {
  transcript: string;
  languageCode: string;
  recordedAtIso: string;
  recordedByName?: string | null;
}

export interface PlacedRoomItem {
  id: string;
  roomId: string;
  name: string;
  spot: ItemSpot;
  slotId?: string;
  pngDataUrl: string;
  shelfObjectKind?: ShelfObjectKind;
  modelParts?: VoxelModelPart[];
  story?: ItemVoiceStory;
  voiceAudioUrl?: string | null;
  creatorName?: string;
  isMemory?: boolean;
  canDelete?: boolean;
  canEditVoice?: boolean;
  x: number;
  y: number;
  z: number;
  createdAtIso: string;
}

export interface PendingItemPlacement {
  roomId: string;
  name: string;
  spot: ItemSpot;
  slotId?: string;
  pngDataUrl: string;
  modelParts?: VoxelModelPart[];
  isMemory?: boolean;
}
