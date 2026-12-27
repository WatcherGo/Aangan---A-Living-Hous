import type {
  CoatStyle,
  CollarStyle,
  DogSizeStyle,
  EarStyle,
  TailStyle,
  VoicePitchStyle,
} from './customization';

export type PhotoAngle = 'front' | 'side' | 'back' | 'extra';

export interface PetPhoto {
  angle: PhotoAngle;
  dataUrl: string;
  width: number;
  height: number;
  originalName: string;
}

export interface EphemeralVideoClip {
  blob: Blob;
  objectUrl: string;
  mimeType: string;
  durationSeconds: number;
  source: 'upload' | 'camera';
}

export type EnergyStyle = 'zoomies' | 'balanced' | 'chill' | 'sleepy';
export type SocialStyle = 'bold' | 'curious' | 'gentle' | 'shy';
export type IdleHabit = 'wander' | 'curled_nap' | 'window_watch' | 'sit_alert';
export type AnalysisSource = 'gemini' | 'local-motion';

export interface PetAppearanceParams {
  coat: CoatStyle;
  ears: EarStyle;
  tail: TailStyle;
  collar: CollarStyle;
  size: DogSizeStyle;
  voice: VoicePitchStyle;
}

export interface PetBehaviorProfile {
  species: string;
  coatColors: string[];
  markings: string;
  energyLevel: number;
  energyStyle: EnergyStyle;
  socialStyle: SocialStyle;
  idleHabit: IdleHabit;
  signatureQuirks: string[];
  personalitySummary: string;
  learnedAtIso: string;
  analysisSource?: AnalysisSource;
}

export interface PetSpriteSheet {
  width: number;
  height: number;
  palette: string[];
  spriteDataUrl: string;
}

export type PetActionId = 'feed' | 'play' | 'pet' | 'sleep';
export type SandboxActionId = PetActionId | 'walk' | 'bath';

export interface SavedPet {
  id: string;
  name: string;
  sprite: PetSpriteSheet;
  behavior: PetBehaviorProfile;
  appearance?: PetAppearanceParams;
  createdAtIso: string;
}

export type PetSpecies = 'dog' | 'cat';

export interface HousePetLook {
  coat: CoatStyle;
  ears: EarStyle;
  tail: TailStyle;
  collar: CollarStyle;
  size: DogSizeStyle;
}

export interface HousePet {
  id: string;
  name: string;
  species: PetSpecies;
  look: HousePetLook;
}

export const MAX_HOUSE_PETS = 3;

export const DEFAULT_HOUSE_PET: HousePet = {
  id: 'default-dog',
  name: 'Pixi',
  species: 'dog',
  look: {
    coat: 'apricot',
    ears: 'floppy',
    tail: 'curved',
    collar: 'red',
    size: 'medium',
  },
};

