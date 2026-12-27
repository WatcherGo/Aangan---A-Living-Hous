import { getScopedName } from '../services/storageScope';

export type DeckTabId = 'care' | 'decor' | 'house' | 'look';

export type BedStyle = 'classic' | 'mint' | 'sunny' | 'berry';
export type RugStyle = 'stripes' | 'checker' | 'solid' | 'off';
export type LampStyle = 'cream' | 'coral' | 'sage' | 'off';
export type PlantStyle = 'leafy' | 'cactus' | 'fern' | 'off';
export type PosterStyle = 'mountain' | 'sunset' | 'paw' | 'night';
export type BowlStyle = 'classic' | 'teal' | 'cream' | 'gold';

export type WallStyle = 'cream' | 'sage' | 'peach' | 'slate';
export type FloorStyle = 'wood' | 'checker' | 'stone' | 'tatami';
export type WindowWeather = 'clear' | 'rain' | 'night' | 'auto';
export type TimeLighting = 'auto' | 'morning' | 'day' | 'evening' | 'night';
export type RoomThemeId = 'cozy' | 'retro' | 'pastel' | 'night';

export type CoatStyle = 'apricot' | 'cream' | 'cocoa' | 'tuxedo' | 'dalmatian';
export type EarStyle = 'floppy' | 'pointy' | 'long';
export type TailStyle = 'curved' | 'curly' | 'stubby';
export type CollarStyle = 'red' | 'teal' | 'gold' | 'berry' | 'none';
export type DogSizeStyle = 'small' | 'medium' | 'large';
export type VoicePitchStyle = 'puppy' | 'medium' | 'big';

export interface DecorCustomization {
  bed: BedStyle;
  rug: RugStyle;
  lamp: LampStyle;
  plant: PlantStyle;
  poster: PosterStyle;
  bowl: BowlStyle;
}

export interface HouseCustomization {
  walls: WallStyle;
  floor: FloorStyle;
  windowWeather: WindowWeather;
  timeLighting: TimeLighting;
  theme: RoomThemeId;
}

export interface LookCustomization {
  coat: CoatStyle;
  ears: EarStyle;
  tail: TailStyle;
  collar: CollarStyle;
  size: DogSizeStyle;
  voice: VoicePitchStyle;
}

export interface PetSandboxCustomization {
  decor: DecorCustomization;
  house: HouseCustomization;
  look: LookCustomization;
}

export const DEFAULT_CUSTOMIZATION: PetSandboxCustomization = {
  decor: {
    bed: 'classic',
    rug: 'stripes',
    lamp: 'cream',
    plant: 'leafy',
    poster: 'mountain',
    bowl: 'classic',
  },
  house: {
    walls: 'cream',
    floor: 'wood',
    windowWeather: 'auto',
    timeLighting: 'auto',
    theme: 'cozy',
  },
  look: {
    coat: 'apricot',
    ears: 'floppy',
    tail: 'curved',
    collar: 'red',
    size: 'medium',
    voice: 'medium',
  },
};

export const ROOM_THEME_PRESETS: Record<
  RoomThemeId,
  {
    label: string;
    decor: Partial<DecorCustomization>;
    house: Omit<HouseCustomization, 'theme'>;
  }
> = {
  cozy: {
    label: 'COZY',
    decor: {
      bed: 'classic',
      rug: 'stripes',
      lamp: 'cream',
      plant: 'leafy',
      poster: 'mountain',
      bowl: 'classic',
    },
    house: {
      walls: 'cream',
      floor: 'wood',
      windowWeather: 'auto',
      timeLighting: 'auto',
    },
  },
  retro: {
    label: 'RETRO',
    decor: {
      bed: 'sunny',
      rug: 'checker',
      lamp: 'coral',
      plant: 'cactus',
      poster: 'sunset',
      bowl: 'gold',
    },
    house: {
      walls: 'peach',
      floor: 'checker',
      windowWeather: 'clear',
      timeLighting: 'evening',
    },
  },
  pastel: {
    label: 'PASTEL',
    decor: {
      bed: 'mint',
      rug: 'solid',
      lamp: 'sage',
      plant: 'fern',
      poster: 'paw',
      bowl: 'teal',
    },
    house: {
      walls: 'sage',
      floor: 'tatami',
      windowWeather: 'clear',
      timeLighting: 'morning',
    },
  },
  night: {
    label: 'NIGHT',
    decor: {
      bed: 'berry',
      rug: 'stripes',
      lamp: 'cream',
      plant: 'fern',
      poster: 'night',
      bowl: 'cream',
    },
    house: {
      walls: 'slate',
      floor: 'stone',
      windowWeather: 'night',
      timeLighting: 'night',
    },
  },
};

export const BED_ORDER: BedStyle[] = ['classic', 'mint', 'sunny', 'berry'];
export const RUG_ORDER: RugStyle[] = ['stripes', 'checker', 'solid', 'off'];
export const LAMP_ORDER: LampStyle[] = ['cream', 'coral', 'sage', 'off'];
export const PLANT_ORDER: PlantStyle[] = ['leafy', 'cactus', 'fern', 'off'];
export const POSTER_ORDER: PosterStyle[] = ['mountain', 'sunset', 'paw', 'night'];
export const BOWL_ORDER: BowlStyle[] = ['classic', 'teal', 'cream', 'gold'];

export const WALL_ORDER: WallStyle[] = ['cream', 'sage', 'peach', 'slate'];
export const FLOOR_ORDER: FloorStyle[] = ['wood', 'checker', 'stone', 'tatami'];
export const WINDOW_WEATHER_ORDER: WindowWeather[] = ['clear', 'rain', 'night', 'auto'];
export const TIME_LIGHTING_ORDER: TimeLighting[] = ['morning', 'day', 'evening', 'night', 'auto'];
export const THEME_ORDER: RoomThemeId[] = ['cozy', 'retro', 'pastel', 'night'];

export const COAT_ORDER: CoatStyle[] = ['apricot', 'cream', 'cocoa', 'tuxedo', 'dalmatian'];
export const EAR_ORDER: EarStyle[] = ['floppy', 'pointy', 'long'];
export const TAIL_ORDER: TailStyle[] = ['curved', 'curly', 'stubby'];
export const COLLAR_ORDER: CollarStyle[] = ['red', 'teal', 'gold', 'berry', 'none'];
export const SIZE_ORDER: DogSizeStyle[] = ['small', 'medium', 'large'];
export const VOICE_ORDER: VoicePitchStyle[] = ['puppy', 'medium', 'big'];

export function cycleValue<T>(list: readonly T[], current: T): T {
  const idx = list.indexOf(current);
  return list[(idx + 1) % list.length];
}

export function voiceStyleToSize(voice: VoicePitchStyle): number {
  if (voice === 'puppy') return 0.1;
  if (voice === 'big') return 0.9;
  return 0.45;
}

export function voiceSizeToStyle(size: number): VoicePitchStyle {
  if (size < 0.3) return 'puppy';
  if (size > 0.68) return 'big';
  return 'medium';
}

const STORAGE_KEY_BASE = 'pixelpet_sandbox_custom_v1';

const isIn = <T extends string>(val: unknown, list: readonly T[]): val is T =>
  typeof val === 'string' && (list as readonly string[]).includes(val);

export function loadSavedCustomization(): PetSandboxCustomization {
  if (typeof window === 'undefined') return DEFAULT_CUSTOMIZATION;
  try {
    const raw = window.localStorage.getItem(getScopedName(STORAGE_KEY_BASE));
    if (!raw) return DEFAULT_CUSTOMIZATION;
    const parsed = JSON.parse(raw) as Partial<PetSandboxCustomization>;
    const d: Partial<DecorCustomization> = parsed?.decor ?? {};
    const h: Partial<HouseCustomization> = parsed?.house ?? {};
    const l: Partial<LookCustomization> = parsed?.look ?? {};
    return {
      decor: {
        bed: isIn(d.bed, BED_ORDER) ? d.bed : DEFAULT_CUSTOMIZATION.decor.bed,
        rug: isIn(d.rug, RUG_ORDER) ? d.rug : DEFAULT_CUSTOMIZATION.decor.rug,
        lamp: isIn(d.lamp, LAMP_ORDER) ? d.lamp : DEFAULT_CUSTOMIZATION.decor.lamp,
        plant: isIn(d.plant, PLANT_ORDER) ? d.plant : DEFAULT_CUSTOMIZATION.decor.plant,
        poster: isIn(d.poster, POSTER_ORDER) ? d.poster : DEFAULT_CUSTOMIZATION.decor.poster,
        bowl: isIn(d.bowl, BOWL_ORDER) ? d.bowl : DEFAULT_CUSTOMIZATION.decor.bowl,
      },
      house: {
        walls: isIn(h.walls, WALL_ORDER) ? h.walls : DEFAULT_CUSTOMIZATION.house.walls,
        floor: isIn(h.floor, FLOOR_ORDER) ? h.floor : DEFAULT_CUSTOMIZATION.house.floor,
        windowWeather: isIn(h.windowWeather, WINDOW_WEATHER_ORDER)
          ? h.windowWeather
          : DEFAULT_CUSTOMIZATION.house.windowWeather,
        timeLighting: isIn(h.timeLighting, TIME_LIGHTING_ORDER)
          ? h.timeLighting
          : DEFAULT_CUSTOMIZATION.house.timeLighting,
        theme: isIn(h.theme, THEME_ORDER) ? h.theme : DEFAULT_CUSTOMIZATION.house.theme,
      },
      look: {
        coat: isIn(l.coat, COAT_ORDER) ? l.coat : DEFAULT_CUSTOMIZATION.look.coat,
        ears: isIn(l.ears, EAR_ORDER) ? l.ears : DEFAULT_CUSTOMIZATION.look.ears,
        tail: isIn(l.tail, TAIL_ORDER) ? l.tail : DEFAULT_CUSTOMIZATION.look.tail,
        collar: isIn(l.collar, COLLAR_ORDER) ? l.collar : DEFAULT_CUSTOMIZATION.look.collar,
        size: isIn(l.size, SIZE_ORDER) ? l.size : DEFAULT_CUSTOMIZATION.look.size,
        voice: isIn(l.voice, VOICE_ORDER) ? l.voice : DEFAULT_CUSTOMIZATION.look.voice,
      },
    };
  } catch {
    return DEFAULT_CUSTOMIZATION;
  }
}

export function saveCustomization(config: PetSandboxCustomization): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getScopedName(STORAGE_KEY_BASE), JSON.stringify(config));
  } catch {
    // Ignore storage quota or private browsing errors cleanly
  }
}
