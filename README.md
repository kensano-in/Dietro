# Dietro — calorie & nutrition tracker

Local-first PWA: React 19, Vite, TypeScript, Tailwind v4, Dexie (IndexedDB), with an Edge AI gateway at `api/ai-parse.ts`.

## Run
```bash
npm install
cp .env.example .env    # add at least one key
npm run dev             # the API runs inside Vite, no extra CLI
npm run lint && npx tsc --noEmit && npm test && npm run build
```

## Deploy (Vercel)
Import the repo (framework preset: Vite), add the variables from `.env.example`, deploy.
`vercel.json` sets the CSP and security headers. `dist/` alone on a static host has no AI.

**Set `APP_ACCESS_CODE`** if you add server keys. The origin check and rate limit stop casual abuse,
but scripts can fake an origin, and the rate limit is per Edge instance.

## AI gateway
- Allowlist of URLs and models: `shared/providers.ts`. Update model IDs there when providers retire them.
- Failover: the selected provider first, then every other provider with a server key, within a 24 s budget.
- Your own key (BYOK): held in React memory, sent only to the selected provider, no failover.
- Voice input uses Groq `whisper-large-v3`, so it needs a Groq key.
- Model output is validated with Zod; macro/calorie mismatches are marked "estimated".

## Data
Everything is in IndexedDB on the device. Export a JSON backup from Settings. The access code is
stored on the device (it is not a provider key) and left out of backups. Photos and audio are sent to
the chosen provider for processing and are not stored by the app. Free AI tiers may retain or train on inputs.

## If AI requests fail
Run `npm run doctor`. It tests each key in `.env` from this device and shows DNS, HTTP status and
timing (keys are never printed). The server terminal also logs one `[ai]` line per attempt.
Without AI, **Instant estimate** covers common foods offline (`src/lib/localFoods.ts`, approximate values).
