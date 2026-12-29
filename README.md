# Aangan: a living house for the family

**Sarvam Year-End Hackathon · Track: Call Family More**

**Live app:** https://ais-pre-lz4ocae3b2dpsyx6hi4kup-208942152939.asia-southeast1.run.app

## The problem

Families live in different cities and often speak different languages with different ease. Calling starts to feel awkward or easy to put off—until weeks pass.

## The idea

*Aangan* means courtyard. It is a 3D house where each family member has a room, real-life photos and objects hold voice stories, messages are heard in the listener's language, and the home gently reminds you who to call next—with warm conversation starters ready before you dial.

## What you can do today

- **Set up your family:** create a shared house with Convex sync, email/password auth, invite codes, character claiming, and customizable 3D avatars.
- **Visit and move between rooms:** a shared living room with up to 3 dogs/cats, plus a personal room for every family member. Tap the floor to walk or switch rooms.
- **Family Phone (Inbox & Call Family):** tap the red wall telephone (rings gently up to 2 times with wave animations when a voice note is waiting) to listen to saved voice notes, translate notes or call openers into any selected Sarvam language, see **3 warm talking points** grounded in recent chats and house memories (`sarvam-105b`), and dial out with one tap.
- **Interactive TV & Radio:** the living room TV previews your first memory photo automatically and plays a 4-second slideshow with titles when tapped (default sunset screen only when no images exist). The tabletop radio replays saved voice notes sequentially—or three built-in looping Web Audio melodies (*Morning Chai*, *Evening Aangan*, *Monsoon Breeze*) in demo mode—without calling Sarvam.
- **Call cadence nudges:** each member tracks `lastCalledAt` (Convex-synced in real houses, local preview in demo). Overdue badges (`5D AGO`, `9D AGO`) and a gentle Living Room pill nudge you to call.
- **Chat & gifts across languages:** type or record voice notes (up to 75s in 3 × 25s parts), translate and play them in another Indian language, and send gifts (`flower`, `sweets`, `diya`, `heart`) with live in-room speech bubbles.
- **Ask Aangan:** speak or type natural requests using Sarvam Dictate and `sarvam-105b` tool calling to draft messages, schedule future reminders, place a call, or open rooms/screens—always with user confirmation before acting.
- **Scheduled family reminders:** future reminders persist in Convex and fire automatically via `ctx.scheduler.runAt` straight into chat with translated audio.
- **Synced memories & voice stories:** hang real photos in the living room wall frames or cut out objects in the browser (`@imgly/background-removal`) for personal 3×3 room shelves, each synced via Convex storage with optional voice notes.
- **Multilingual UI:** English, Hindi (`hi-IN`), and Tamil (`ta-IN`) with full 306/306 key coverage.
- **Instant Demo Courtyard:** explore a pre-populated private demo house (staggered call cadence, sample Tamil/Hindi messages, memory photos on the TV, built-in radio melodies, interactive call-opener previews, and reserved fictional `555-01xx` sample dialer numbers).

## Built with Sarvam

| Product | Used for | Code |
| :--- | :--- | :--- |
| Saaras (`saaras:v4`) | Speech-to-text for voice notes and item stories | `server/sarvamRoutes.ts` |
| Dictate (`dictate-v1`) | Voice input for Ask Aangan with family/pet vocabulary biasing | `server/sarvamRoutes.ts` |
| `sarvam-105b` | Ask Aangan tool router + **Before You Call** starter generator (`/call-opener`) | `server/sarvamRoutes.ts` |
| Mayura (`mayura:v1`) | Translation into the listener's language (chat, reminders, call openers, UI script) | `server/sarvamRoutes.ts`, `scripts/translate-ui.mjs` |
| Bulbul (`bulbul:v3`) | Speaking translated messages, reminders, and call openers | `server/sarvamRoutes.ts` |

Supports 11 Indian language codes: `en-IN`, `hi-IN`, `bn-IN`, `ta-IN`, `te-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `gu-IN`, `pa-IN`, `od-IN`.

```text
Voice -> Saaras / Dictate -> text -> sarvam-105b (Ask Aangan / Call Opener) -> confirm -> Mayura -> Bulbul -> audio
```

## How it works

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Three.js
- **Backend:** Express API (`server/app.ts`) running locally via `server.ts` and on Vercel via `api/index.ts` and `vercel.json`
- **Sync, auth & storage:** Convex (`convex/schema.ts`, `@convex-dev/auth`, Convex file storage, `ctx.scheduler.runAt` reminders, atomic demo quota tracking in `convex/demoLimits.ts`); pure-browser fallback when `VITE_CONVEX_URL` is unset
- **Security:** Every `/api/sarvam/*` route verifies a Convex Bearer session token via `requireHouseAuth`, caps text/audio payloads, zeroes uploaded audio buffers in `finally`, and protects public demo usage with daily house and Sarvam call quotas
- **On-device cutouts:** `@imgly/background-removal` + `onnxruntime-web`

## Run it locally

```bash
npm install
cp .env.example .env   # add SARVAM_API_KEY (and optional VITE_CONVEX_URL)
npm run dev            # http://localhost:3000
```

## Current limits

- **Demo Mode privacy & quotas:** demo houses use reserved fictional `555-01xx` sample dialer numbers (no real phone numbers are stored or exposed) and cap usage at 25 Sarvam calls/house.
- **Microphone permissions:** embedded previews may block microphone access—open the app in its own tab for voice recording.
- **First background removal:** downloads the on-device segmentation model on first use, so the first cutout is slower.
- **UI languages:** voice and message translation support 11 Indian languages; the full UI chrome is currently translated for English, Hindi, and Tamil.
