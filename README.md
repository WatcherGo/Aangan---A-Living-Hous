# Aangan: a living house for the family

**Sarvam Year-End Hackathon · Track: Call Family More**

**Live app:** https://ais-pre-lz4ocae3b2dpsyx6hi4kup-208942152939.asia-southeast1.run.app

## The problem

Families live in different cities and often speak different languages with different ease. Calling starts to feel like a chore, so people put it off.

## The idea

*Aangan* means courtyard. It is a 3D house where each family member has a room, things from real life can be placed inside, and messages are heard in the listener's language. The house gives you a reason to start talking.

## What you can do today

- **Set up your family:** add up to 4 members with a name, language and a character you build step by step.
- **Visit rooms:** a shared living room with a pet, plus a room for each member.
- **Chat across languages:** type or record a message, then read and play it in another Indian language.
- **Bring real things home:** photograph an item, remove the background in the browser, and place it in a room as a 3D pixel object.
- **Tell its story:** tap a placed item to record a story and play it in a chosen language.

## Built with Sarvam

| Product | Used for | Code |
| :--- | :--- | :--- |
| Saaras (`saaras:v4`) | Speech-to-text for voice notes and item stories | `server/sarvamRoutes.ts` |
| Mayura (`mayura:v1`) | Translation into the listener's language | `server/sarvamRoutes.ts` |
| Bulbul (`bulbul:v3`) | Speaking the translated message | `server/sarvamRoutes.ts` |

Supports 11 language codes, including English, Hindi, Tamil, Telugu, Bengali and Marathi.

```text
Voice -> Saaras -> text -> Mayura -> translated text -> Bulbul -> audio
```

## How it works

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Three.js
- **Backend:** Express server that keeps API keys off the browser
- **Cutouts:** `@imgly/background-removal`, running on the device
- **Other AI:** Google Gemini, for pet behaviour and item analysis
- **Storage:** IndexedDB and localStorage in the browser

## Run it locally

```bash
npm install
cp .env.example .env   # add SARVAM_API_KEY and GEMINI_API_KEY
npm run dev            # http://localhost:3000
```

## Current limits

- Data stays on one device. Family members on other phones do not see it yet.
- The microphone may be blocked inside embedded previews. Open the app in its own tab.
- The first background removal downloads a model, so it is slower.

## Next

- Shared house across phones
- Family reminders, spoken by the member's character
- Call ideas from room activity using Sarvam 105B
