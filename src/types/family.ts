export interface FamilyMember {
  id: string;
  name: string;
  relation: string;
  badgeColor: string;
}

export const SAMPLE_FAMILY_MEMBERS: FamilyMember[] = [
  {
    id: 'amma',
    name: 'Amma',
    relation: 'Mother',
    badgeColor: '#D9822B',
  },
  {
    id: 'appa',
    name: 'Appa',
    relation: 'Father',
    badgeColor: '#3D6B8E',
  },
  {
    id: 'aarav',
    name: 'Aarav',
    relation: 'Brother',
    badgeColor: '#4D9B8E',
  },
  {
    id: 'diya',
    name: 'Diya',
    relation: 'Sister',
    badgeColor: '#C65A45',
  },
  {
    id: 'dadi',
    name: 'Dadi',
    relation: 'Grandmother',
    badgeColor: '#B58939',
  },
];
