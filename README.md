# Aangan: a living house for the family

**Sarvam Year-End Hackathon · Track: Call Family More**

**Live app:** https://ais-pre-lz4ocae3b2dpsyx6hi4kup-208942152939.asia-southeast1.run.app

## The problem

Families live in different cities and often speak different languages with different ease. Calling starts to feel like a chore, so people put it off.

## The idea

*Aangan* means courtyard. It is a 3D house where each family member has a room, things from real life can be placed inside, and messages are heard in the listener's language. The house gives you a reason to start talking.

## What you can do today

- **Set up your family:** create a shared house with Convex sync, claim your character, add family members, and customize avatars.
- **Visit and move between rooms:** a shared living room with up to 3 pets (dogs and cats), plus a room for each member. Tap the floor to walk or use Go Here to move rooms.
- **Chat across languages:** type or record a message (up to 25s), then read and play it in another Indian language.
- **Ask Aangan:** speak or type a request with Sarvam Dictate and `sarvam-105b` to draft a message or suggest call ideas, then confirm before translating and sending.
- **Bring real things home:** photograph an item, remove the background in the browser, place it in a room, and record a voice story in a chosen language.

## Built with Sarvam

| Product | Used for | Code |
| :--- | :--- | :--- |
| Saaras (`saaras:v4`) | Speech-to-text for voice notes and item stories | `server/sarvamRoutes.ts` |
| Dictate (`dictate-v1`) | Clean voice input for Ask Aangan with member and pet vocabulary | `server/sarvamRoutes.ts` |
| `sarvam-105b` | Picks `send_message` or `call_ideas` for Ask Aangan | `server/sarvamRoutes.ts` |
| Mayura (`mayura:v1`) | Translation into the listener's language | `server/sarvamRoutes.ts` |
| Bulbul (`bulbul:v3`) | Speaking the translated message | `server/sarvamRoutes.ts` |

Supports 11 language codes, including English, Hindi, Tamil, Telugu, Bengali and Marathi.

```text
Voice -> Saaras / Dictate -> text -> sarvam-105b (Ask Aangan) -> confirm -> Mayura -> Bulbul -> audio
```

## How it works

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Three.js
- **Backend:** Express app (`server/app.ts`) running locally via `server.ts` and on Vercel via `api/index.ts` and `vercel.json`
- **Sync & auth:** Convex (members, avatars, locations, pets, chat messages and voice audio); local demo mode stays in the browser
- **Cutouts:** `@imgly/background-removal`, running on the device

## Run it locally

```bash
npm install
cp .env.example .env   # add SARVAM_API_KEY (and optional VITE_CONVEX_URL)
npm run dev            # http://localhost:3000
```

## Current limits

- Placed room items and voice stories are stored locally in the browser (IndexedDB).
- The microphone may be blocked inside embedded previews. Open the app in its own tab.
- The first background removal downloads a model, so it is slower.
- Public `/api/sarvam/*` routes need auth or rate limiting before wide sharing.

## Next

- Protect `/api/sarvam/*` with verified Convex auth tokens or per-IP rate limits
- Sync placed room items and stories across phones with Convex
- Family reminders, spoken by each member's character
