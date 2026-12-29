import { LIVING_ROOM_ID } from '../types/family';
import { PlacedRoomItem } from '../types/itemCapture';

export interface DemoAlbumEntry {
  id: string;
  themeLabel: string;
  title: string;
  imageUrl: string;
  creatorName: string;
  caption: string;
  targetRoomId: string;
  targetItemId: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DEMO_MEMORY_PREFIX = 'demo-memory-';

const SHELF_ORIGIN_X = 0.78;
const SHELF_ORIGIN_Y = 0.04;
const SHELF_ORIGIN_Z = -2.84;
const SHELF_COL_X = [-0.54, 0, 0.54] as const;
const SHELF_ROW_Y = [0.56, 1.16, 1.76] as const;
const SHELF_SLOT_Z = 0.04;

function shelfPos(row: 0 | 1 | 2, col: 0 | 1 | 2) {
  return {
    slotId: `shelf_${row}_${col}`,
    x: SHELF_ORIGIN_X + SHELF_COL_X[col],
    y: SHELF_ORIGIN_Y + SHELF_ROW_Y[row],
    z: SHELF_ORIGIN_Z + SHELF_SLOT_Z,
  };
}

export const DEMO_ALBUM_ENTRIES: DemoAlbumEntry[] = [
  {
    id: 'album-festivals',
    themeLabel: 'FESTIVALS',
    title: 'Diwali Courtyard Diyas',
    imageUrl: '/assets/demo/festivals.jpg',
    creatorName: 'Dadi',
    caption:
      'Marigold garlands overhead, chalk flower rangoli on the tiles, and rows of earthen diyas glowing after dusk.',
    targetRoomId: LIVING_ROOM_ID,
    targetItemId: `${DEMO_MEMORY_PREFIX}living-frame-right`,
  },
  {
    id: 'album-cooking',
    themeLabel: 'COOKING',
    title: 'Sunday Masala & Ladoos',
    imageUrl: '/assets/demo/cooking.jpg',
    creatorName: 'Amma',
    caption:
      'Steaming brass handi, open spice dabba, and a fresh plate of golden puris and besan ladoos for the whole family.',
    targetRoomId: 'amma',
    targetItemId: `${DEMO_MEMORY_PREFIX}amma-cooking`,
  },
  {
    id: 'album-garden',
    themeLabel: 'GARDEN',
    title: 'Tulsi & Courtyard Garden',
    imageUrl: '/assets/demo/garden.jpg',
    creatorName: 'Amma',
    caption:
      'Morning sun on the painted terracotta tulsi planter, orange marigolds, and white jasmine climbing the veranda trellis.',
    targetRoomId: 'amma',
    targetItemId: `${DEMO_MEMORY_PREFIX}amma-garden`,
  },
  {
    id: 'album-chai',
    themeLabel: 'CHAI',
    title: 'Evening Kulhad Chai',
    imageUrl: '/assets/demo/chai.jpg',
    creatorName: 'Appa',
    caption:
      'Two steaming kulhads of ginger cardamom masala chai and a hammered brass kettle by the sunlit window.',
    targetRoomId: LIVING_ROOM_ID,
    targetItemId: `${DEMO_MEMORY_PREFIX}living-frame-left`,
  },
  {
    id: 'album-school-day',
    themeLabel: 'SCHOOL DAY',
    title: 'Morning Tiffin & Satchel',
    imageUrl: '/assets/demo/school-day.jpg',
    creatorName: 'Aarav',
    caption:
      'Ruled notebooks, steel three-tier tiffin box, blue geometry tin, and school bag packed on the veranda desk.',
    targetRoomId: 'aarav',
    targetItemId: `${DEMO_MEMORY_PREFIX}aarav-school`,
  },
  {
    id: 'album-pet',
    themeLabel: 'PET',
    title: 'Pixi on the Durrie',
    imageUrl: '/assets/demo/pet.jpg',
    creatorName: 'Diya',
    caption:
      'Pixi curled up happily on the striped cotton durrie mat with her red ball after racing around the courtyard.',
    targetRoomId: 'diya',
    targetItemId: `${DEMO_MEMORY_PREFIX}diya-pet`,
  },
];

export function isBuiltInDemoMemoryId(id: string): boolean {
  return id.startsWith(DEMO_MEMORY_PREFIX);
}

interface ShelfMemorySpec {
  id: string;
  roomId: string;
  row: 0 | 1 | 2;
  col: 0 | 1 | 2;
  name: string;
  imageUrl: string;
  creatorName: string;
  transcript: string;
  daysAgo: number;
}

const DEMO_SHELF_SPECS: ShelfMemorySpec[] = [
  // Amma
  {
    id: `${DEMO_MEMORY_PREFIX}amma-cooking`,
    roomId: 'amma',
    row: 2,
    col: 0,
    name: 'Sunday Masala & Ladoos',
    imageUrl: '/assets/demo/cooking.jpg',
    creatorName: 'Amma',
    transcript:
      'Fresh puris and besan ladoos ready on the counter—come home soon so we can cook together.',
    daysAgo: 3,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}amma-garden`,
    roomId: 'amma',
    row: 1,
    col: 1,
    name: 'Tulsi & Courtyard Garden',
    imageUrl: '/assets/demo/garden.jpg',
    creatorName: 'Amma',
    transcript:
      'The jasmine buds opened right after sunrise by the terracotta tulsi pot.',
    daysAgo: 4,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}amma-chai`,
    roomId: 'amma',
    row: 2,
    col: 2,
    name: 'Afternoon Masala Chai',
    imageUrl: '/assets/demo/chai.jpg',
    creatorName: 'Amma',
    transcript:
      'Crushed ginger and cardamom simmering in the brass kettle for our 5 PM break.',
    daysAgo: 2,
  },
  // Appa
  {
    id: `${DEMO_MEMORY_PREFIX}appa-chai`,
    roomId: 'appa',
    row: 2,
    col: 0,
    name: 'Morning Kulhad Chai',
    imageUrl: '/assets/demo/chai.jpg',
    creatorName: 'Appa',
    transcript:
      'First cup of strong ginger chai by the lattice window before starting work.',
    daysAgo: 2,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}appa-festivals`,
    roomId: 'appa',
    row: 1,
    col: 1,
    name: 'Courtyard Diwali Lights',
    imageUrl: '/assets/demo/festivals.jpg',
    creatorName: 'Appa',
    transcript:
      'Remember stringing the marigold garlands across the veranda beam together?',
    daysAgo: 6,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}appa-garden`,
    roomId: 'appa',
    row: 2,
    col: 2,
    name: 'Veranda Marigold Pots',
    imageUrl: '/assets/demo/garden.jpg',
    creatorName: 'Appa',
    transcript:
      'Morning watering round with the old copper can keeps the veranda cool.',
    daysAgo: 5,
  },
  // Aarav
  {
    id: `${DEMO_MEMORY_PREFIX}aarav-school`,
    roomId: 'aarav',
    row: 2,
    col: 0,
    name: 'Morning Tiffin & Satchel',
    imageUrl: '/assets/demo/school-day.jpg',
    creatorName: 'Aarav',
    transcript:
      'Steel tiffin packed and science notebook open before running for the morning bus.',
    daysAgo: 1,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}aarav-pet`,
    roomId: 'aarav',
    row: 1,
    col: 2,
    name: 'Pixi on the Durrie',
    imageUrl: '/assets/demo/pet.jpg',
    creatorName: 'Aarav',
    transcript:
      'Pixi refuses to let go of her red ball even when she takes her nap.',
    daysAgo: 3,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}aarav-festivals`,
    roomId: 'aarav',
    row: 2,
    col: 1,
    name: 'Diwali Courtyard Diyas',
    imageUrl: '/assets/demo/festivals.jpg',
    creatorName: 'Aarav',
    transcript:
      'We lined up earthen diyas all the way down the courtyard stairs.',
    daysAgo: 7,
  },
  // Diya
  {
    id: `${DEMO_MEMORY_PREFIX}diya-pet`,
    roomId: 'diya',
    row: 1,
    col: 0,
    name: 'Pixi on the Durrie',
    imageUrl: '/assets/demo/pet.jpg',
    creatorName: 'Diya',
    transcript:
      'Look at Pixi smiling in the warm afternoon sun on our woven durrie!',
    daysAgo: 2,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}diya-garden`,
    roomId: 'diya',
    row: 2,
    col: 1,
    name: 'Courtyard Marigolds',
    imageUrl: '/assets/demo/garden.jpg',
    creatorName: 'Diya',
    transcript:
      'The courtyard flowers bloomed bright orange just in time for the weekend.',
    daysAgo: 4,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}diya-school`,
    roomId: 'diya',
    row: 2,
    col: 2,
    name: 'Veranda Study Desk',
    imageUrl: '/assets/demo/school-day.jpg',
    creatorName: 'Diya',
    transcript:
      'Drawing diagrams with my blue geometry tin before Amma packs the tiffin.',
    daysAgo: 1,
  },
  // Dadi
  {
    id: `${DEMO_MEMORY_PREFIX}dadi-cooking`,
    roomId: 'dadi',
    row: 2,
    col: 0,
    name: 'Festive Puris & Ladoos',
    imageUrl: '/assets/demo/cooking.jpg',
    creatorName: 'Dadi',
    transcript:
      'Roasted besan and cardamom rolled into warm ladoos—saved an extra jar for you.',
    daysAgo: 3,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}dadi-festivals`,
    roomId: 'dadi',
    row: 2,
    col: 1,
    name: 'Rangoli & Clay Diyas',
    imageUrl: '/assets/demo/festivals.jpg',
    creatorName: 'Dadi',
    transcript:
      'Lighting the courtyard lantern together always makes the whole house feel bright.',
    daysAgo: 6,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}dadi-garden`,
    roomId: 'dadi',
    row: 1,
    col: 1,
    name: 'Morning Tulsi Watering',
    imageUrl: '/assets/demo/garden.jpg',
    creatorName: 'Dadi',
    transcript:
      'Fresh tulsi leaves by the pillar ready for evening masala chai.',
    daysAgo: 5,
  },
];

export function buildDemoBuiltInMemories(now = Date.now()): PlacedRoomItem[] {
  const wallFrames: PlacedRoomItem[] = [
    {
      id: `${DEMO_MEMORY_PREFIX}living-frame-left`,
      roomId: LIVING_ROOM_ID,
      name: 'Evening Kulhad Chai',
      spot: 'wall',
      slotId: 'frame_left',
      pngDataUrl: '/assets/demo/chai.jpg',
      isMemory: true,
      creatorName: 'Appa',
      canDelete: true,
      canEditVoice: false,
      story: {
        transcript:
          'Steaming kulhad masala chai with crushed ginger and cardamom by the sunlit veranda window.',
        languageCode: 'en-IN',
        recordedAtIso: new Date(now - 2 * DAY_MS).toISOString(),
        recordedByName: 'Appa',
      },
      x: -2.36,
      y: 2.52,
      z: -3.1,
      createdAtIso: new Date(now - 2 * DAY_MS).toISOString(),
    },
    {
      id: `${DEMO_MEMORY_PREFIX}living-frame-right`,
      roomId: LIVING_ROOM_ID,
      name: 'Diwali Courtyard Diyas',
      spot: 'wall',
      slotId: 'frame_right',
      pngDataUrl: '/assets/demo/festivals.jpg',
      isMemory: true,
      creatorName: 'Dadi',
      canDelete: true,
      canEditVoice: false,
      story: {
        transcript:
          'Marigold garlands, flower rangoli on the tiles, and clay diyas glowing all along the courtyard.',
        languageCode: 'en-IN',
        recordedAtIso: new Date(now - 5 * DAY_MS).toISOString(),
        recordedByName: 'Dadi',
      },
      x: -1.62,
      y: 2.52,
      z: -3.1,
      createdAtIso: new Date(now - 5 * DAY_MS).toISOString(),
    },
  ];

  const shelfItems: PlacedRoomItem[] = DEMO_SHELF_SPECS.map((spec) => {
    const pos = shelfPos(spec.row, spec.col);
    const iso = new Date(now - spec.daysAgo * DAY_MS).toISOString();
    return {
      id: spec.id,
      roomId: spec.roomId,
      name: spec.name,
      spot: 'shelf',
      slotId: pos.slotId,
      pngDataUrl: spec.imageUrl,
      isMemory: true,
      creatorName: spec.creatorName,
      canDelete: true,
      canEditVoice: false,
      story: {
        transcript: spec.transcript,
        languageCode: 'en-IN',
        recordedAtIso: iso,
        recordedByName: spec.creatorName,
      },
      x: pos.x,
      y: pos.y,
      z: pos.z,
      createdAtIso: iso,
    };
  });

  return [...wallFrames, ...shelfItems];
}
