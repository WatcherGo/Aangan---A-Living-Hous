export type SarvamLanguageCode =
  | 'hi-IN'
  | 'ta-IN'
  | 'te-IN'
  | 'kn-IN'
  | 'ml-IN'
  | 'bn-IN'
  | 'mr-IN'
  | 'gu-IN'
  | 'pa-IN'
  | 'od-IN'
  | 'en-IN';

export interface SarvamLanguageOption {
  code: SarvamLanguageCode;
  label: string;
  nativeLabel: string;
}

export const SARVAM_LANGUAGES: SarvamLanguageOption[] = [
  { code: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'ta-IN', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { code: 'te-IN', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'kn-IN', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { code: 'ml-IN', label: 'Malayalam', nativeLabel: 'മലയാളം' },
  { code: 'bn-IN', label: 'Bengali', nativeLabel: 'বাংলা' },
  { code: 'mr-IN', label: 'Marathi', nativeLabel: 'मराठी' },
  { code: 'gu-IN', label: 'Gujarati', nativeLabel: 'ગુજરાતી' },
  { code: 'pa-IN', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ' },
  { code: 'od-IN', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ' },
  { code: 'en-IN', label: 'English (India)', nativeLabel: 'English' },
];

export function getSarvamLanguageName(code?: string | null): string | null {
  if (!code || code === 'unknown' || code === 'auto') return null;
  const matched = SARVAM_LANGUAGES.find((lang) => lang.code === code);
  if (!matched) return code;
  return matched.code === 'en-IN' ? 'English' : matched.label;
}

export function formatSarvamLanguageBadge(code?: string | null): string | null {
  if (!code || code === 'unknown' || code === 'auto') return null;
  const matched = SARVAM_LANGUAGES.find((lang) => lang.code === code);
  if (!matched) return code;
  if (matched.code === 'en-IN') return 'English';
  return `${matched.label} (${matched.nativeLabel})`;
}

export const LIVING_ROOM_ID = 'living-room';

export interface RoomColorOverrides {
  wall: string;
  wallCap: string;
  rugBorder: string;
  rugCenter: string;
  rugSolid: string;
  rugCheckerAlt: string;
}

export type FamilyMemberKind = 'human' | 'pet';

export interface FamilyMember {
  id: string;
  name: string;
  relation: string;
  badgeColor: string;
  kind: FamilyMemberKind;
  defaultLanguageCode: SarvamLanguageCode;
  voiceSpeaker: 'priya' | 'shubh';
  roomColors?: RoomColorOverrides;
  phoneNumber?: string;
  lastCalledAt?: number;
}

const E164_PHONE_RE = /^\+[1-9]\d{6,14}$/;

export function parseE164PhoneInput(
  raw: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const compact = raw.replace(/[\s().-]+/g, '');
  if (!compact) {
    return { ok: true, value: '' };
  }
  if (!E164_PHONE_RE.test(compact)) {
    return {
      ok: false,
      error: 'Include country code, e.g. +919876543210.',
    };
  }
  return { ok: true, value: compact };
}

export function buildTelHref(phoneNumber?: string): string | null {
  if (!phoneNumber || !E164_PHONE_RE.test(phoneNumber)) return null;
  return `tel:${phoneNumber}`;
}

export function buildWhatsAppHref(phoneNumber?: string): string | null {
  if (!phoneNumber || !E164_PHONE_RE.test(phoneNumber)) return null;
  return `https://wa.me/${phoneNumber.slice(1)}`;
}

const DEMO_DIALER_NUMBERS: Record<string, string> = {
  amma: '+12025550101',
  appa: '+12025550102',
  aarav: '+12025550103',
  diya: '+12025550104',
  dadi: '+12025550105',
};

export function getDemoDialerNumber(memberId: string): string {
  return DEMO_DIALER_NUMBERS[memberId] ?? '+12025550100';
}

export const SAMPLE_FAMILY_MEMBERS: FamilyMember[] = [
  {
    id: 'amma',
    name: 'Amma',
    relation: 'Mother',
    badgeColor: '#D9822B',
    kind: 'human',
    defaultLanguageCode: 'ta-IN',
    voiceSpeaker: 'priya',
    phoneNumber: '+12025550101',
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
    id: 'appa',
    name: 'Appa',
    relation: 'Father',
    badgeColor: '#3D6B8E',
    kind: 'human',
    defaultLanguageCode: 'hi-IN',
    voiceSpeaker: 'shubh',
    phoneNumber: '+12025550102',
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
    id: 'aarav',
    name: 'Aarav',
    relation: 'Brother',
    badgeColor: '#4D9B8E',
    kind: 'human',
    defaultLanguageCode: 'en-IN',
    voiceSpeaker: 'shubh',
    phoneNumber: '+12025550103',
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
    id: 'diya',
    name: 'Diya',
    relation: 'Sister',
    badgeColor: '#C65A45',
    kind: 'human',
    defaultLanguageCode: 'te-IN',
    voiceSpeaker: 'priya',
    phoneNumber: '+12025550104',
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
    id: 'dadi',
    name: 'Dadi',
    relation: 'Grandmother',
    badgeColor: '#B58939',
    kind: 'human',
    defaultLanguageCode: 'gu-IN',
    voiceSpeaker: 'priya',
    phoneNumber: '+12025550105',
    roomColors: {
      wall: '#E6DCC8',
      wallCap: '#D0C4AC',
      rugBorder: '#5B673D',
      rugCenter: '#B58939',
      rugSolid: '#7B8451',
      rugCheckerAlt: '#5B673D',
    },
  },
];

export const DEFAULT_PET_MEMBER: FamilyMember = {
  id: 'pet',
  name: 'Pixi',
  relation: 'Family Pet',
  badgeColor: '#8B5E3C',
  kind: 'pet',
  defaultLanguageCode: 'en-IN',
  voiceSpeaker: 'shubh',
};

export const GENDERS = ['man', 'woman'] as const;
export type Gender = (typeof GENDERS)[number];

export const HEIGHT_STYLES = ['short', 'medium', 'tall'] as const;
export type HeightStyle = (typeof HEIGHT_STYLES)[number];

export const FACE_SHAPES = ['round', 'oval', 'square'] as const;
export type FaceShape = (typeof FACE_SHAPES)[number];

export const HAIR_STYLES = ['short', 'long', 'bun'] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];

export const HAIR_COLORS = ['#1D1B18', '#4A2E1B', '#7A5230', '#B8B0A6'] as const;
export const SKIN_TONES = ['#F2CEB1', '#D9A478', '#B3774B', '#78492C'] as const;

export const WOMAN_OUTFIT_STYLES = ['saree', 'kurti'] as const;
export const MAN_OUTFIT_STYLES = ['kurta', 'shirt-pants'] as const;
export const OUTFIT_STYLES = ['saree', 'kurti', 'kurta', 'shirt-pants'] as const;
export type OutfitStyle = (typeof OUTFIT_STYLES)[number];

export const DRESS_COLORS = ['#C65A45', '#3D6B8E', '#3E7C67', '#D9822B'] as const;

export interface HumanAppearanceTraits {
  gender: Gender;
  height: HeightStyle;
  faceShape: FaceShape;
  hairStyle: HairStyle;
  hairColor: string;
  skinTone: string;
  outfitStyle: OutfitStyle;
  dressColor: string;
}

export interface SavedHumanAvatar {
  memberId: string;
  traits: HumanAppearanceTraits;
  updatedAtIso: string;
}

export const DEFAULT_HUMAN_TRAITS: HumanAppearanceTraits = {
  gender: 'woman',
  height: 'medium',
  faceShape: 'oval',
  hairStyle: 'long',
  hairColor: HAIR_COLORS[0],
  skinTone: SKIN_TONES[1],
  outfitStyle: 'saree',
  dressColor: DRESS_COLORS[0],
};

export const DEFAULT_CHARACTER_SPOT = {
  x: 0.05,
  z: 0.15,
} as const;

export interface MemberLocation {
  memberId: string;
  roomId: string;
  x: number;
  z: number;
}

export type CharacterPose = 'stand' | 'sit_chair' | 'sit_floor' | 'work_laptop';

export interface RoomCharacter {
  memberId: string;
  name: string;
  traits: HumanAppearanceTraits;
  location: MemberLocation;
  isClaimedByMe: boolean;
  pose?: CharacterPose;
  fixedYaw?: number;
}
