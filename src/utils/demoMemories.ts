import { LIVING_ROOM_ID, SarvamLanguageCode } from '../types/family';
import { PlacedRoomItem, ShelfObjectKind } from '../types/itemCapture';

export interface DemoAlbumEntry {
  id: string;
  themeLabel: string;
  title: string;
  imageUrl: string;
  creatorName: string;
  languageCode: SarvamLanguageCode;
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

function makeKeepsakeThumbnailDataUrl(kind: ShelfObjectKind): string {
  let shapes = '';
  if (kind === 'trophy') {
    shapes = `
      <rect x="11" y="6" width="10" height="8" fill="#E2B53B" stroke="#1D1B18" stroke-width="1"/>
      <rect x="8" y="7" width="3" height="5" fill="none" stroke="#1D1B18" stroke-width="1.2"/>
      <rect x="21" y="7" width="3" height="5" fill="none" stroke="#1D1B18" stroke-width="1.2"/>
      <rect x="14" y="14" width="4" height="6" fill="#D4A93E" stroke="#1D1B18" stroke-width="1"/>
      <rect x="10" y="20" width="12" height="5" fill="#5A3A24" stroke="#1D1B18" stroke-width="1"/>
      <rect x="13" y="22" width="6" height="2" fill="#F4B41B"/>
    `;
  } else if (kind === 'radio') {
    shapes = `
      <rect x="6" y="10" width="20" height="14" fill="#5A3A24" stroke="#1D1B18" stroke-width="1.2"/>
      <rect x="8" y="12" width="16" height="10" fill="#9A6B46"/>
      <rect x="9" y="14" width="7" height="1.5" fill="#1D1B18"/>
      <rect x="9" y="17" width="7" height="1.5" fill="#1D1B18"/>
      <rect x="9" y="20" width="7" height="1.5" fill="#1D1B18"/>
      <rect x="18" y="14" width="5" height="3" fill="#FFCE7A" stroke="#1D1B18" stroke-width="0.8"/>
      <circle cx="20.5" cy="19.5" r="1.5" fill="#D4A93E" stroke="#1D1B18" stroke-width="0.8"/>
    `;
  } else if (kind === 'books') {
    shapes = `
      <rect x="7" y="9" width="5" height="16" fill="#4C8385" stroke="#1D1B18" stroke-width="1"/>
      <rect x="12" y="7" width="5" height="18" fill="#B93524" stroke="#1D1B18" stroke-width="1"/>
      <rect x="17" y="10" width="5" height="15" fill="#D7A43F" stroke="#1D1B18" stroke-width="1"/>
      <rect x="22" y="14" width="3" height="11" fill="#5A3A24" stroke="#1D1B18" stroke-width="1"/>
    `;
  } else if (kind === 'diya') {
    shapes = `
      <rect x="7" y="20" width="18" height="4" fill="#4C8385" stroke="#1D1B18" stroke-width="1"/>
      <rect x="9" y="17" width="14" height="3" fill="#EFEAE0" stroke="#1D1B18" stroke-width="1"/>
      <rect x="12" y="12" width="8" height="5" fill="#D4A93E" stroke="#1D1B18" stroke-width="1"/>
      <rect x="15" y="7" width="2" height="5" fill="#FFAA3B"/>
      <rect x="14" y="8" width="4" height="3" fill="#FFCE7A"/>
    `;
  } else if (kind === 'vase') {
    shapes = `
      <rect x="15" y="5" width="2" height="7" fill="#3F753B"/>
      <rect x="11" y="7" width="5" height="3" fill="#68A84C"/>
      <rect x="16" y="6" width="3" height="3" fill="#E2B53B"/>
      <rect x="12" y="12" width="8" height="3" fill="#7EA289" stroke="#1D1B18" stroke-width="1"/>
      <rect x="11" y="15" width="10" height="11" fill="#EFEAE0" stroke="#1D1B18" stroke-width="1"/>
    `;
  } else if (kind === 'chai') {
    shapes = `
      <rect x="8" y="22" width="16" height="3" fill="#EFEAE0" stroke="#1D1B18" stroke-width="1"/>
      <rect x="11" y="11" width="10" height="11" fill="#7EA289" stroke="#1D1B18" stroke-width="1"/>
      <rect x="21" y="13" width="3" height="6" fill="none" stroke="#1D1B18" stroke-width="1.2"/>
      <rect x="12" y="10" width="8" height="2" fill="#7B4E2D"/>
      <rect x="14" y="6" width="1.5" height="3" fill="#8B8273"/>
      <rect x="17" y="5" width="1.5" height="4" fill="#8B8273"/>
    `;
  } else if (kind === 'clock') {
    shapes = `
      <rect x="8" y="8" width="16" height="16" fill="#5A3A24" stroke="#1D1B18" stroke-width="1.2"/>
      <rect x="10" y="10" width="12" height="12" fill="#D4A93E"/>
      <rect x="11.5" y="11.5" width="9" height="9" fill="#EFEAE0"/>
      <rect x="15.2" y="13" width="1.6" height="4" fill="#1D1B18"/>
      <rect x="15.2" y="15.2" width="4" height="1.6" fill="#B93524"/>
    `;
  } else if (kind === 'plant') {
    shapes = `
      <rect x="10" y="17" width="12" height="8" fill="#B85D3B" stroke="#1D1B18" stroke-width="1"/>
      <rect x="9" y="15" width="14" height="3" fill="#B85D3B" stroke="#1D1B18" stroke-width="1"/>
      <rect x="11" y="8" width="10" height="7" fill="#68A84C" stroke="#1D1B18" stroke-width="1"/>
      <rect x="13" y="6" width="6" height="5" fill="#3F753B"/>
    `;
  } else {
    // tray
    shapes = `
      <rect x="6" y="21" width="20" height="3" fill="#5A3A24" stroke="#1D1B18" stroke-width="1"/>
      <rect x="8" y="15" width="7" height="6" fill="#7EA289" stroke="#1D1B18" stroke-width="1"/>
      <rect x="17" y="12" width="6" height="9" fill="#EFEAE0" stroke="#1D1B18" stroke-width="1"/>
      <rect x="16" y="10" width="8" height="2" fill="#B85D3B" stroke="#1D1B18" stroke-width="0.8"/>
    `;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="64" height="64"><rect width="32" height="32" fill="#EAE4D3"/>${shapes}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const DEMO_ALBUM_ENTRIES: DemoAlbumEntry[] = [
  {
    id: 'album-festivals',
    themeLabel: 'FESTIVALS',
    title: 'Diwali Courtyard Diyas',
    imageUrl: '/assets/demo/festivals.jpg',
    creatorName: 'Dadi',
    languageCode: 'gu-IN',
    caption:
      'ગલગોટાના તોરણ, આંગણામાં રંગોળી અને સાંજે ઝગમગતા માટીના દીવાઓની આ યાદ.',
    targetRoomId: LIVING_ROOM_ID,
    targetItemId: `${DEMO_MEMORY_PREFIX}living-frame-right`,
  },
  {
    id: 'album-cooking',
    themeLabel: 'COOKING',
    title: 'Sunday Masala & Ladoos',
    imageUrl: '/assets/demo/cooking.jpg',
    creatorName: 'Amma',
    languageCode: 'ta-IN',
    caption:
      'சூடான பூரியும் நெய் மணக்கும் பேசன் லட்டுவும் தயாராக இருக்கு — சீக்கிரம் வீட்டுக்கு வா, சேர்ந்து சமைக்கலாம்.',
    targetRoomId: 'amma',
    targetItemId: `${DEMO_MEMORY_PREFIX}amma-cooking`,
  },
  {
    id: 'album-garden',
    themeLabel: 'GARDEN',
    title: 'Courtyard Tulsi Pot',
    imageUrl: '/assets/demo/garden.jpg',
    creatorName: 'Amma',
    languageCode: 'ta-IN',
    caption:
      'அதிகாலை வெயிலில் துளசி மாடத்தின் பக்கத்தில் மல்லிகை மொட்டுகள் பூத்துவிட்டன.',
    targetRoomId: 'amma',
    targetItemId: `${DEMO_MEMORY_PREFIX}amma-plant`,
  },
  {
    id: 'album-chai',
    themeLabel: 'CHAI',
    title: 'Evening Kulhad Chai',
    imageUrl: '/assets/demo/chai.jpg',
    creatorName: 'Appa',
    languageCode: 'hi-IN',
    caption:
      'धूप वाली बरामदे की खिड़की के पास अदरक और इलायची वाली गरम कुल्हड़ मसाला चाय।',
    targetRoomId: LIVING_ROOM_ID,
    targetItemId: `${DEMO_MEMORY_PREFIX}living-frame-left`,
  },
  {
    id: 'album-school-day',
    themeLabel: 'SCHOOL DAY',
    title: 'Morning Tiffin & Satchel',
    imageUrl: '/assets/demo/school-day.jpg',
    creatorName: 'Aarav',
    languageCode: 'en-IN',
    caption:
      'Steel tiffin packed and science notebook open before running for the morning bus.',
    targetRoomId: 'aarav',
    targetItemId: `${DEMO_MEMORY_PREFIX}aarav-school`,
  },
  {
    id: 'album-pet',
    themeLabel: 'PET',
    title: 'Pixi on the Durrie',
    imageUrl: '/assets/demo/pet.jpg',
    creatorName: 'Diya',
    languageCode: 'te-IN',
    caption:
      'మధ్యాహ్నపు ఎండలో మన దరీ మీద పిక్సీ ఎర్ర బంతితో ఎంత సంతోషంగా నవ్వుతుందో చూడండి!',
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
  imageUrl?: string;
  shelfObjectKind?: ShelfObjectKind;
  creatorName: string;
  languageCode: SarvamLanguageCode;
  transcript: string;
  daysAgo: number;
}

const DEMO_SHELF_SPECS: ShelfMemorySpec[] = [
  // Amma (Tamil - ta-IN)
  {
    id: `${DEMO_MEMORY_PREFIX}amma-cooking`,
    roomId: 'amma',
    row: 2,
    col: 0,
    name: 'Sunday Masala & Ladoos',
    imageUrl: '/assets/demo/cooking.jpg',
    creatorName: 'Amma',
    languageCode: 'ta-IN',
    transcript:
      'சூடான பூரியும் நெய் மணக்கும் பேசன் லட்டுவும் தயாராக இருக்கு — சீக்கிரம் வீட்டுக்கு வா, சேர்ந்து சமைக்கலாம்.',
    daysAgo: 3,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}amma-diya`,
    roomId: 'amma',
    row: 2,
    col: 2,
    name: 'Brass Evening Diya',
    shelfObjectKind: 'diya',
    creatorName: 'Amma',
    languageCode: 'ta-IN',
    transcript:
      'அந்தியில் வாசலில் விளக்கேற்றும் பித்தளைத் தீபமும் தினசரி பாசுரப் புத்தகங்களும்.',
    daysAgo: 5,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}amma-plant`,
    roomId: 'amma',
    row: 1,
    col: 1,
    name: 'Courtyard Tulsi Pot',
    shelfObjectKind: 'plant',
    creatorName: 'Amma',
    languageCode: 'ta-IN',
    transcript:
      'அதிகாலை வெயிலில் துளசி மாடத்தின் பக்கத்தில் மல்லிகை மொட்டுகள் பூத்துவிட்டன.',
    daysAgo: 4,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}amma-chai`,
    roomId: 'amma',
    row: 1,
    col: 0,
    name: 'Afternoon Masala Chai',
    shelfObjectKind: 'chai',
    creatorName: 'Amma',
    languageCode: 'ta-IN',
    transcript:
      'மாலை ஐந்து மணி இடைவேளைக்கு பித்தளைக் கெட்டிலில் இஞ்சி ஏலக்காய் மசாலா சாய் கொதிக்கிறது.',
    daysAgo: 2,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}amma-tray`,
    roomId: 'amma',
    row: 0,
    col: 2,
    name: 'Spice Jar & Bowl',
    shelfObjectKind: 'tray',
    creatorName: 'Amma',
    languageCode: 'ta-IN',
    transcript:
      'அடுப்படியில் ஏலக்காய், கிராம்பு, மஞ்சள் வைத்திருக்கும் சின்ன மரத் தட்டும் பீங்கான் கிண்ணமும்.',
    daysAgo: 6,
  },

  // Appa (Hindi - hi-IN)
  {
    id: `${DEMO_MEMORY_PREFIX}appa-radio`,
    roomId: 'appa',
    row: 2,
    col: 0,
    name: 'Vintage Walnut Radio',
    shelfObjectKind: 'radio',
    creatorName: 'Appa',
    languageCode: 'hi-IN',
    transcript:
      'सुबह की चाय के साथ इस पुराने रेडियो पर पुराने गीत और खबरें सुनना मेरी सबसे पसंदीदा आदत है।',
    daysAgo: 2,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}appa-clock`,
    roomId: 'appa',
    row: 2,
    col: 2,
    name: 'Brass Rim Table Clock',
    shelfObjectKind: 'clock',
    creatorName: 'Appa',
    languageCode: 'hi-IN',
    transcript:
      'दादाजी की पुरानी मेज़ की घड़ी, जिसकी टिक-टिक पूरे कमरे को शांत और समयबद्ध रखती है।',
    daysAgo: 8,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}appa-festivals`,
    roomId: 'appa',
    row: 1,
    col: 1,
    name: 'Courtyard Diwali Lights',
    imageUrl: '/assets/demo/festivals.jpg',
    creatorName: 'Appa',
    languageCode: 'hi-IN',
    transcript:
      'याद है जब हम दोनों ने मिलकर बरामदे के खंभों पर गेंदे की मालाएँ सजाई थीं?',
    daysAgo: 6,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}appa-trophy`,
    roomId: 'appa',
    row: 1,
    col: 2,
    name: 'Community Award Trophy',
    shelfObjectKind: 'trophy',
    creatorName: 'Appa',
    languageCode: 'hi-IN',
    transcript:
      'मोहल्ले के पुस्तकालय अभियान के लिए मिला यह सम्मान हमेशा याद दिलाता है कि सब साथ मिलकर क्या कर सकते हैं।',
    daysAgo: 12,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}appa-chai`,
    roomId: 'appa',
    row: 0,
    col: 1,
    name: 'Morning Kulhad Chai',
    shelfObjectKind: 'chai',
    creatorName: 'Appa',
    languageCode: 'hi-IN',
    transcript:
      'काम शुरू करने से पहले जालीदार खिड़की के पास सुबह की पहली कड़क अदरक चाय।',
    daysAgo: 1,
  },

  // Aarav (English - en-IN)
  {
    id: `${DEMO_MEMORY_PREFIX}aarav-trophy`,
    roomId: 'aarav',
    row: 2,
    col: 0,
    name: 'Inter-School Trophy',
    shelfObjectKind: 'trophy',
    creatorName: 'Aarav',
    languageCode: 'en-IN',
    transcript:
      'Won this golden trophy at the district science and quiz finals—Appa put it on the top shelf the moment I got home.',
    daysAgo: 5,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}aarav-books`,
    roomId: 'aarav',
    row: 2,
    col: 1,
    name: 'Favorite Storybooks',
    shelfObjectKind: 'books',
    creatorName: 'Aarav',
    languageCode: 'en-IN',
    transcript:
      'Three worn hardcover adventure books and the walnut bookend Dadi gifted me on my birthday.',
    daysAgo: 4,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}aarav-pet`,
    roomId: 'aarav',
    row: 1,
    col: 2,
    name: 'Pixi on the Durrie',
    imageUrl: '/assets/demo/pet.jpg',
    creatorName: 'Aarav',
    languageCode: 'en-IN',
    transcript:
      'Pixi refuses to let go of her red ball even when she takes her nap.',
    daysAgo: 3,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}aarav-clock`,
    roomId: 'aarav',
    row: 1,
    col: 0,
    name: 'Study Desk Clock',
    shelfObjectKind: 'clock',
    creatorName: 'Aarav',
    languageCode: 'en-IN',
    transcript:
      'Set to 6:15 AM every school morning so I never miss the veranda bus with my tiffin.',
    daysAgo: 2,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}aarav-school`,
    roomId: 'aarav',
    row: 0,
    col: 1,
    name: 'Morning Tiffin & Satchel',
    imageUrl: '/assets/demo/school-day.jpg',
    creatorName: 'Aarav',
    languageCode: 'en-IN',
    transcript:
      'Steel tiffin packed and science notebook open before running for the morning bus.',
    daysAgo: 1,
  },

  // Diya (Telugu - te-IN)
  {
    id: `${DEMO_MEMORY_PREFIX}diya-trophy`,
    roomId: 'diya',
    row: 2,
    col: 0,
    name: 'Art Competition Trophy',
    shelfObjectKind: 'trophy',
    creatorName: 'Diya',
    languageCode: 'te-IN',
    transcript:
      'పాఠశాల చిత్రలేఖన పోటీలో గెలిచిన బంగారు ట్రోఫీ — అమ్మ నా గదిలో మొదటి వరుసలో పెట్టింది.',
    daysAgo: 7,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}diya-vase`,
    roomId: 'diya',
    row: 2,
    col: 2,
    name: 'Painted Ceramic Vase',
    shelfObjectKind: 'vase',
    creatorName: 'Diya',
    languageCode: 'te-IN',
    transcript:
      'వాకిట్లో పూసిన బంతిపూల కొమ్మలతో నా బల్లపై అలంకరించిన సిరామిక్ కూజా.',
    daysAgo: 3,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}diya-pet`,
    roomId: 'diya',
    row: 1,
    col: 0,
    name: 'Pixi on the Durrie',
    imageUrl: '/assets/demo/pet.jpg',
    creatorName: 'Diya',
    languageCode: 'te-IN',
    transcript:
      'మధ్యాహ్నపు ఎండలో మన దరీ మీద పిక్సీ ఎర్ర బంతితో ఎంత సంతోషంగా నవ్వుతుందో చూడండి!',
    daysAgo: 2,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}diya-books`,
    roomId: 'diya',
    row: 1,
    col: 2,
    name: 'Sketchbooks & Notes',
    shelfObjectKind: 'books',
    creatorName: 'Diya',
    languageCode: 'te-IN',
    transcript:
      'అమ్మ టిఫిన్ సర్దేలోపు నా నీలి జామెట్రీ బాక్స్‌తో వరండాలో బొమ్మలు గీయడానికి దాచిన పుస్తకాలు.',
    daysAgo: 1,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}diya-garden`,
    roomId: 'diya',
    row: 0,
    col: 1,
    name: 'Courtyard Marigolds',
    imageUrl: '/assets/demo/garden.jpg',
    creatorName: 'Diya',
    languageCode: 'te-IN',
    transcript:
      'వారాంతానికి ముందే మన వాకిట్లో బంతిపూలు ప్రకాశవంతమైన నారింజ రంగులో పూశాయి.',
    daysAgo: 4,
  },

  // Dadi (Gujarati - gu-IN)
  {
    id: `${DEMO_MEMORY_PREFIX}dadi-diya`,
    roomId: 'dadi',
    row: 2,
    col: 0,
    name: 'Heirloom Brass Diya',
    shelfObjectKind: 'diya',
    creatorName: 'Dadi',
    languageCode: 'gu-IN',
    transcript:
      'સાંજની આરતી વખતે પ્રગટાવવાનો આ પિત્તળનો દીવો અને ભજનની ચોપડીઓ મને હંમેશા શાંતિ આપે છે.',
    daysAgo: 4,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}dadi-tray`,
    roomId: 'dadi',
    row: 2,
    col: 2,
    name: 'Homemade Ladoo Jar',
    shelfObjectKind: 'tray',
    creatorName: 'Dadi',
    languageCode: 'gu-IN',
    transcript:
      'શેકેલા ચણાના લોટ અને એલચીમાંથી ગરમ લાડુ અને મસાલાનો ડબ્બો — તારા માટે ખાસ સાચવ્યો છે.',
    daysAgo: 3,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}dadi-plant`,
    roomId: 'dadi',
    row: 1,
    col: 1,
    name: 'Morning Tulsi Pot',
    shelfObjectKind: 'plant',
    creatorName: 'Dadi',
    languageCode: 'gu-IN',
    transcript:
      'સાંજની મસાલા ચા માટે થાંભલા પાસે તાજાં તુલસીનાં પાન અને ગલગોટાનો કુંજો તૈયાર છે.',
    daysAgo: 5,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}dadi-radio`,
    roomId: 'dadi',
    row: 1,
    col: 2,
    name: 'Evening Bhajan Radio',
    shelfObjectKind: 'radio',
    creatorName: 'Dadi',
    languageCode: 'gu-IN',
    transcript:
      'બપોરના આરામ પછી આ જૂના રેડિયો પર સંગીત સાંભળીને બધાને યાદ કરું છું.',
    daysAgo: 2,
  },
  {
    id: `${DEMO_MEMORY_PREFIX}dadi-festivals`,
    roomId: 'dadi',
    row: 0,
    col: 1,
    name: 'Rangoli & Clay Diyas',
    imageUrl: '/assets/demo/festivals.jpg',
    creatorName: 'Dadi',
    languageCode: 'gu-IN',
    transcript:
      'સાથે મળીને આંગણાનું ફાનસ પ્રગટાવવાથી આખું ઘર હંમેશા ઉજળું લાગે છે.',
    daysAgo: 6,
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
          'धूप वाली बरामदे की खिड़की के पास अदरक और इलायची वाली गरम कुल्हड़ मसाला चाय।',
        languageCode: 'hi-IN',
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
          'ગલગોટાના તોરણ, આંગણામાં રંગોળી અને સાંજે ઝગમગતા માટીના દીવાઓની આ યાદ.',
        languageCode: 'gu-IN',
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
    const thumbnail =
      spec.imageUrl ??
      (spec.shelfObjectKind
        ? makeKeepsakeThumbnailDataUrl(spec.shelfObjectKind)
        : '/assets/demo/festivals.jpg');
    return {
      id: spec.id,
      roomId: spec.roomId,
      name: spec.name,
      spot: 'shelf',
      slotId: pos.slotId,
      pngDataUrl: thumbnail,
      ...(spec.shelfObjectKind ? { shelfObjectKind: spec.shelfObjectKind } : {}),
      isMemory: true,
      creatorName: spec.creatorName,
      canDelete: true,
      canEditVoice: false,
      story: {
        transcript: spec.transcript,
        languageCode: spec.languageCode,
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
