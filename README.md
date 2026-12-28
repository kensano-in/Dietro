# Dietro — Nutrition Tracker

A mobile-first, OLED-dark nutrition tracker. Meals, water, profile settings, bodyweight and saved foods are stored locally in IndexedDB with Dexie. AI parsing is optional and goes through a server-side allowlisted proxy.

## Stack

- React 19, Vite, TypeScript
- Tailwind CSS v4
- Dexie / IndexedDB (local-first)
- Zod-validated AI proxy at `/api/ai-parse`
- Vercel serverless deployment and installable PWA shell

## Run locally

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and add server-side provider keys.
3. Run `npm run dev`.
4. Check with `npm run lint`, `npx tsc --noEmit`, and `npm run build`.

Do not prefix provider secrets with `VITE_`. The browser never receives provider environment variables. Configure one or more of `GEMINI_API_KEYS`, `NVIDIA_API_KEYS`, `GROQ_API_KEYS` and `OPENROUTER_API_KEYS` on the server. Each variable accepts a comma-separated key list. The optional `X-User-AI-Key` header is used only for the current request and is never persisted or logged.

## AI provider allowlist

- Gemini: `generativelanguage.googleapis.com/v1beta/openai/chat/completions`
- NVIDIA: `integrate.api.nvidia.com/v1/chat/completions`
- Groq: `api.groq.com/openai/v1/chat/completions` and `whisper-large-v3` transcription
- OpenRouter: `openrouter.ai/api/v1/chat/completions` (`:free` models only)

The proxy uses fixed provider URLs; client input cannot select a host or URL. Requests are validated before provider calls, outputs are parsed and strictly schema-validated, and API responses are sent with no-store caching.

## Local-first data

No account or remote database is required. Export a JSON backup from Settings and keep a copy somewhere safe. Import validates the backup before replacing local records. Clearing browser site data will remove the local database.

## Deployment

Deploy the repository to Vercel. Add provider keys as server Environment Variables (not build variables), configure `APP_ALLOWED_ORIGINS`, and redeploy. Static hosting without a serverless `/api` route supports manual logging but not AI parsing.
