# Aangan

**Track:** Call Family More (Sarvam Buildathon)  
**Project Start Date:** December 25, 2026 (Day 1)  
**Live Preview:** https://ais-pre-lz4ocae3b2dpsyx6hi4kup-208942152939.asia-southeast1.run.app

---

## What

**Aangan** (courtyard) is an interactive 3D shared family house built to help families living apart talk and call each other more naturally.

### The Problem
Most "call family" tools treat calling like an overdue chore -- sending guilt-inducing reminders or static voice-note cards. When generations speak different primary languages or live busy schedules across cities, cold-calling starts to feel awkward, so people postpone it.

### Our Approach
Instead of another reminder card or linear feed, **Aangan** brings the whole family and their pet together under **one shared house and living room**, with connected personal spaces inside:
- **All Together in One House (`Home`)**: Everyone -- elders, kids, and the family pet -- shares one living room courtyard where daily moments, voice notes, and room activity appear together in one place.
- **Visit Personal Rooms (`Family`)**: Step from the shared house into Amma's, Appa's, Dadi's, or a sibling's 3D room, interact with objects in their space, and start a call straight from inside their room.
- **Cross-Language Voice in the Room (`Chat`)**: Speak a quick voice note in your own language and let your relative hear it in theirs -- played directly in the shared house or their room.
- **Shared Decorating & Gifting (`Build`)**: Drop a small plant, mug, lamp, or room item into the shared house or someone's room so every little change sparks a warm check-in.

---

## How

### Implemented Today (Day 1 -- December 25, 2026)
- **High-DPI 3D Voxel Room Engine (`src/components/sandbox/`)**:
  - Native Three.js cutaway corner room rendered with `2048x2048` soft shadows and crisp `NearestFilter` procedural surface textures (fur, wood grain, wall plaster, woven fabric, terracotta, foliage).
  - Rich micro-voxel interior: corner molding, window with latch, curtains, sill mug, 3D outdoor sky (drifting clouds, moon/stars, rain weather cycle), clickable lamp, bookshelves, poster, bowls, and squishable bed cushion.
  - Interactive raycasting on room props (`lamp`, `plant`, `window`, `floor`, character) paired with procedural Web Audio API sound effects (`src/utils/retroAudio.ts`).
- **4-Tab Retro Navigation, Family Rooms & Live Sarvam Chat (`src/components/layout/`, `src/components/family/`, `src/components/chat/`)**:
  - Fixed bottom 4-tab bar (`Home`, `Chat`, `Build`, `Family`) with active tab highlighting and safe-area spacing so content is never covered.
  - `Home` displays the **Aangan** shared family house landing screen; `Family` opens personal 3D rooms for `Amma`, `Appa`, `Aarav`, `Diya`, and `Dadi`.
  - `Chat` provides live multilingual family voice and text messaging powered by **Sarvam AI** (`Saaras` speech-to-text, `Mayura` translation, and `Bulbul` voice synthesis) across 11 Indian languages.
- **64x64 Client-Side Sprite Generator (`src/utils/`, `src/components/create/`)**:
  - Multi-angle photo upload and downscaling (`<= 384x384`) paired with an in-browser `64x64` quantized sprite generator (`1px` ink outline, 12-shade palette, 2x2 Bayer dithering) persisted locally in IndexedDB (`src/services/storage.ts`).
- **Backend Server (`server.ts`, `server/`)**:
  - Express + Vite middleware server hosting secure server-side `/api/sarvam/*` and `/api/pet/*` proxy routes without exposing keys to the browser.

### Sarvam AI Integration
| Capability | Sarvam Component | Status & Role in Aangan |
| :--- | :--- | :--- |
| Multilingual Speech-to-Text | **Saaras (`saaras:v4`)** | **Live (`POST /api/sarvam/transcribe`):** Transcribes browser voice recordings across Indian languages into the family chat composer. |
| Cross-Generational Translation | **Mayura (`mayura:v1`)** | **Live (`POST /api/sarvam/translate-and-speak`):** Translates family messages into the recipient's selected Indian language. |
| Natural Voice Playback | **Bulbul (`bulbul:v3`)** | **Live (`POST /api/sarvam/translate-and-speak`):** Synthesizes spoken audio in the target Indian language for one-tap playback inside `Chat`. |
| House Activity & Call Bridge | **Sarvam 105B** | **Planned (Day 2-3):** Summarizes real room activity and gifts into brief in-room prompts that lead to a 1-tap call. |

### Project Structure
```text
.
├── index.html                  # App entry & metadata
├── package.json                # Dependencies & scripts
├── server.ts                   # Express + Vite server entry (port 3000)
├── server/                     # Server-side AI & API routes
└── src/
    ├── App.tsx                 # Root navigation & state
    ├── types/                  # Family, navigation, and avatar data models
    ├── services/               # Client storage (IndexedDB) & API helpers
    ├── utils/                  # Audio synthesis & 64x64 sprite processing
    └── components/
        ├── layout/             # Header, fixed 4-tab bottom bar, tab shells
        ├── family/             # Family member list & room entry
        ├── sandbox/            # Three.js 3D room, raycasting, voxel builders
        └── create/             # Photo & clip capture flow
```

### Local Setup
1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env` and add required keys (`SARVAM_API_KEY` when Sarvam routes are active, plus `APP_URL`). Never commit secrets or expose keys client-side.
3. **Run development server:**
   ```bash
   npm run dev
   ```
   The app runs on `http://localhost:3000`.
4. **Build & type-check:**
   ```bash
   npm run lint
   npm run build
   ```

---

## Next

### Build Timeline (Reset to December 25, 2026)
- **Day 1 (Dec 25 -- Complete):** Established the 3D voxel room engine, crisp surface textures, 64x64 sprite pipeline, 4-tab navigation shell, and `Family` member list opening personal 3D rooms.
- **Day 2 (Dec 26):** Build `Chat` and in-room Sarvam voice messaging (`Saaras` -> `Mayura` -> `Bulbul`) plus per-member language preferences and a direct **Call** action inside each room.
- **Day 3 (Dec 27):** Build `Home` (shared family courtyard summary powered by `Sarvam 105B` over real activity) and `Build` (gift and customize furniture/plants in family members' 3D rooms).
- **Day 4 (Final Polish):** End-to-end multilingual voice flow testing, responsive mobile checks, and final hackathon demo submission.
