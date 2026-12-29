# Aangan: a living house for the family

**Sarvam Year-End Hackathon · Track: Call Family More**

- **Live App:** https://aangan-pied.vercel.app
- **Demo Video (YouTube):** https://youtu.be/AJj0tFevBBk
- **Demo Video (Local MP4, 7.6 MB):** [./public/assets/aistudio/aangan-video-v2_027dc026.mp4](./public/assets/aistudio/aangan-video-v2_027dc026.mp4)

<video src="./public/assets/aistudio/aangan-video-v2_027dc026.mp4" controls width="100%">
  Your viewer does not support inline video playback. Watch on YouTube: https://youtu.be/AJj0tFevBBk
</video>

[![Watch the Aangan Demo Video on YouTube](https://img.youtube.com/vi/AJj0tFevBBk/maxresdefault.jpg)](https://youtu.be/AJj0tFevBBk)

*Watch the embedded MP4 above, or click the thumbnail to watch on YouTube.*

---

## What is Aangan?

Families live in different cities and often speak different languages with different ease. Calling starts to feel awkward or easy to put off—until weeks pass.

*Aangan* means courtyard. It is a shared 3D pixel house where every family member has their own room, real photos and shelf objects carry voice stories, messages are translated and spoken in the listener's language, and the house gently reminds you who to call next—with warm conversation starters ready before you dial.

## What you can do

- **Shared family house & personal rooms:** Create a house synced with Convex (email/password auth, invite codes, character claiming, customizable 3D avatars, and up to 3 dogs/cats). Switch between the Living Room and any member's room, tap the floor to walk, or tap **Move Me Here** to bring your character into the room you are viewing.
- **Family Phone (Inbox & Call Family):**
  - When a voice note is waiting, the red wall telephone gently rings (up to 2 bursts with ring-wave animation and a one-time tooltip) and shows an amber note badge.
  - **Inbox** plays saved voice notes (playing saved audio first, calling Sarvam only when generating missing voice) and lets you translate any note into any of the 11 supported Indian languages via the language selector, caching translations per `(note, language)`.
  - **Call Family** shows call-cadence badges (`5D AGO`, `9D AGO`), generates **3 warm talking points** grounded in recent chats and memories (`sarvam-105b`), offers an opening line you can hear in their language or translate into any selected language, and opens your phone dialer or WhatsApp while logging today's check-in.
- **Living Room TV & Tabletop Radio:**
  - The **TV** previews your first memory photo automatically and plays a 4-second slideshow with titles when tapped (showing the default sunset screen only when no images exist).
  - The **Radio** replays saved voice notes and memory audio clips sequentially—never calling Sarvam. In demo mode without saved audio, it plays three built-in looping Web Audio melodies (*Morning Chai*, *Evening Aangan*, *Monsoon Breeze*) with **Next** and **Stop** controls.
  - All room audio shares a single channel controller so sounds never overlap, respect mute, and stop immediately when leaving the room, opening a modal, recording, or backgrounding the app.
- **Voice Chat, Long Recordings & Gifts:** Send typed messages or voice notes up to **75 seconds** (recorded cleanly in 3 × 25s chunks on the same microphone stream, transcribed in order, then sent once—or left for editing if over the input limit). Translate and play replies in any listener's language and send gifts (`flower`, `sweets`, `diya`, `heart`) with live in-room speech bubbles.
- **Ask Aangan (Tool-Calling Assistant):** Speak or type requests using Sarvam Dictate and `sarvam-105b` tool calling to draft messages, schedule future reminders, dial a member, or jump to a room/screen—always confirming before acting.
- **Scheduled Family Reminders:** Persist future reminders in Convex and fire them automatically via `ctx.scheduler.runAt` straight into chat with translated audio.
- **Synced Memories & Shelf Voice Stories:** Hang real photos in the living room wall frames or cut out objects directly in the browser (`@imgly/background-removal`) for personal 3×3 room shelves—each synced via Convex storage with optional voice stories.
- **Multilingual UI:** Full **306 / 306** key parity across **English**, **Hindi (`hi-IN`)**, and **Tamil (`ta-IN`)**, plus voice and translation support across 11 Indian languages.
- **Instant Demo Courtyard:** Explore a pre-populated private demo house right away—staggered call cadence, sample Tamil/Hindi messages, memory photos on the TV, built-in radio melodies, interactive call-opener previews, and reserved fictional `555-01xx` sample dialer numbers (no real phone numbers exposed).

## Built with Sarvam

| Product | Role in Aangan | Where |
| :--- | :--- | :--- |
| Saaras (`saaras:v4`) | Speech-to-text for voice notes and item voice stories | `server/sarvamRoutes.ts` |
| Dictate (`dictate-v1`) | Voice input for Ask Aangan with family/pet vocabulary biasing | `server/sarvamRoutes.ts` |
| `sarvam-105b` | Ask Aangan tool router + Before You Call starter generator (`/call-opener`) | `server/sarvamRoutes.ts` |
| Mayura (`mayura:v1`) | Translation into the listener's or chosen language (chat, inbox, reminders, call openers, UI script) | `server/sarvamRoutes.ts`, `scripts/translate-ui.mjs` |
| Bulbul (`bulbul:v3`) | Speech synthesis for translated messages, reminders, and call openers | `server/sarvamRoutes.ts` |

Supported language codes (11): `en-IN`, `hi-IN`, `bn-IN`, `ta-IN`, `te-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `gu-IN`, `pa-IN`, `od-IN`.

```text
Voice -> Saaras / Dictate -> text -> sarvam-105b (Ask Aangan / Call Opener) -> confirm -> Mayura -> Bulbul -> audio
```

## How it works

### Stack
- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Three.js
- **API Server:** Express (`server/app.ts`) served locally via `server.ts` and deployed on Vercel via `api/index.ts` and `vercel.json`
- **Database, Auth & Storage:** Convex (`convex/schema.ts`, `@convex-dev/auth`, Convex file storage, `ctx.scheduler.runAt` scheduled reminders, daily demo quotas in `convex/demoLimits.ts`); pure-browser fallback when `VITE_CONVEX_URL` is unset
- **On-device Cutouts:** `@imgly/background-removal` + `onnxruntime-web`

### Key directories
- `src/components/sandbox/` — 3D voxel room canvas, TV/radio/phone interactions, speech bubbles, member action menu, item story panel
- `src/components/chat/` — Translated chat threads, message bubbles, voice note playback
- `src/components/ask/` — Ask Aangan voice/text assistant modal
- `src/hooks/useVoiceRecorder.ts` — Chunked microphone recorder (up to 75s / 3 × 25s)
- `src/utils/roomAudioController.ts` — Single-channel audio coordinator, 2-ring phone bell, and 3 Web Audio radio melodies
- `src/i18n/` — `en.json`, `generated/hi-IN.json`, `generated/ta-IN.json` (306 keys each)
- `server/` & `api/` — Authenticated Sarvam proxy routes and Vercel serverless entry
- `convex/` — Auth, houses, members, chat, pets, memories, reminders, and demo limits

### Security & privacy
- Every `/api/sarvam/*` route verifies a Convex Bearer session token via `requireHouseAuth`.
- Text and audio payloads are validated and capped (`multer` 4 MB upload limit); uploaded audio buffers are zeroed in `finally`.
- Secrets live strictly in server-side environment variables—never in client bundles or UI fields.
- Public demo houses use reserved fictional `555-01xx` dialer numbers and daily Sarvam call quotas (`25` calls/house).

## Run locally

```bash
npm install
cp .env.example .env
# Fill in:
#   SARVAM_API_KEY=...
#   CONVEX_URL=...
#   VITE_CONVEX_URL=...
npm run dev
```

Open `http://localhost:3000`.

Useful scripts:
```bash
npm run build    # Production build to dist/
npm run lint     # TypeScript type-check (tsc --noEmit)
npm start        # Run server.ts on PORT (default 3000)
```

## Deploy (Vercel + Convex)

1. Deploy Convex backend:
   ```bash
   npx convex deploy
   ```
2. Configure environment variables in Vercel:
   - `SARVAM_API_KEY`
   - `CONVEX_URL`
   - `VITE_CONVEX_URL`
3. Deploy the app via Vercel (`vercel.json` builds `dist/` with `npm run build` and routes `/api/*` to `api/index.ts` with a 60s timeout).
4. Live deployment: `https://aangan-pied.vercel.app`

## Credits

See [`CREDITS.md`](./CREDITS.md) for demo image credits. All built-in demo illustrations in `public/assets/demo/` and `public/assets/demo-courtyard-memory.png` were created specifically for Aangan, and demo radio melodies are synthesized locally with the Web Audio API.

## Current limits

- **Demo Mode:** Uses reserved fictional `555-01xx` sample dialer numbers (no real numbers stored) and caps Sarvam usage at 25 calls/house.
- **Microphone permissions:** Embedded preview iframes may block microphone access—open the live site directly in its own tab to record voice notes.
- **First object cutout:** Downloads the on-device segmentation model on first use, so the initial cutout takes longer.
- **UI chrome languages:** Voice and message translation support 11 Indian languages; the full UI interface is currently localized in English, Hindi, and Tamil.

## What's next

- Add pre-recorded multilingual demo voice clips to showcase natural speech on first tap even in offline previews.
- Expand full UI localization across the remaining 8 supported Indian languages.
- Add push notifications for incoming family voice notes and call reminders on mobile PWAs.
- Split large UI containers (`App.tsx`, `SandboxRoomCanvas.tsx`, `AskAanganModal.tsx`) into smaller hooks and sub-modules and lazy-load secondary modals to trim initial bundle size.
