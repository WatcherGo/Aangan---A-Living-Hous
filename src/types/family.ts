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
}

export const SARVAM_LANGUAGES: SarvamLanguageOption[] = [
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'ta-IN', label: 'Tamil' },
  { code: 'te-IN', label: 'Telugu' },
  { code: 'kn-IN', label: 'Kannada' },
  { code: 'ml-IN', label: 'Malayalam' },
  { code: 'bn-IN', label: 'Bengali' },
  { code: 'mr-IN', label: 'Marathi' },
  { code: 'gu-IN', label: 'Gujarati' },
  { code: 'pa-IN', label: 'Punjabi' },
  { code: 'od-IN', label: 'Odia' },
  { code: 'en-IN', label: 'English (India)' },
];

export interface FamilyMember {
  id: string;
  name: string;
  relation: string;
  badgeColor: string;
  defaultLanguageCode: SarvamLanguageCode;
  voiceSpeaker: 'priya' | 'shubh';
}

export const SAMPLE_FAMILY_MEMBERS: FamilyMember[] = [
  {
    id: 'amma',
    name: 'Amma',
    relation: 'Mother',
    badgeColor: '#D9822B',
    defaultLanguageCode: 'ta-IN',
    voiceSpeaker: 'priya',
  },
  {
    id: 'appa',
    name: 'Appa',
    relation: 'Father',
    badgeColor: '#3D6B8E',
    defaultLanguageCode: 'hi-IN',
    voiceSpeaker: 'shubh',
  },
  {
    id: 'aarav',
    name: 'Aarav',
    relation: 'Brother',
    badgeColor: '#4D9B8E',
    defaultLanguageCode: 'en-IN',
    voiceSpeaker: 'shubh',
  },
  {
    id: 'diya',
    name: 'Diya',
    relation: 'Sister',
    badgeColor: '#C65A45',
    defaultLanguageCode: 'te-IN',
    voiceSpeaker: 'priya',
  },
  {
    id: 'dadi',
    name: 'Dadi',
    relation: 'Grandmother',
    badgeColor: '#B58939',
    defaultLanguageCode: 'gu-IN',
    voiceSpeaker: 'priya',
  },
];
