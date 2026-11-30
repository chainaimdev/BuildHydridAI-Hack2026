# CLAUDE.md — Heirloom Finder (#BuildHybridAI 2026)

Read `PROJECT_CONTEXT.md` first: it is the ground truth (status, decisions, where things are, what is not done).
Also obey `AGENTS.md`: this Next.js version differs from training data; read `node_modules/next/dist/docs/` before
changing Next.js code.

## What the app does (one paragraph)
Gemini Nano in her Chrome turns a private photo + her words into a *wish* made only of fixed list values
(call A, `ONLY_ON_DEVICE`). Cloud Gemini via Firebase AI Logic indexes a seller's *public* video into catalogue
entries with seconds (call B, `ONLY_IN_CLOUD`). Plain code (`src/lib/pudavai/matcher.ts`) ranks entries against
the wish. Her approval becomes a test-mode signed mandate. Her photo never leaves the device.

## Rules that must never break
1. **Private image → `ONLY_ON_DEVICE`, always**, whatever the toggle, consent, Nano status or Remote Config
   (`dataClass: "private_image"` in `src/lib/firebase/router.ts`). Never add a cloud fallback for it.
2. **Public video → `ONLY_IN_CLOUD`, always** (`dataClass: "public_video"`).
3. **Private words stay on device** while Remote Config `pudavai_allow_cloud_words` is false (default).
4. **The gate** (`src/lib/pudavai/gate.ts`) refuses any image part on a cloud-capable mode. Do not bypass it;
   every model call goes through `ask()` in `src/state/hybrid-store.tsx`.
5. **Wish and index schemas are enum-only** (`wish-schema.ts`, `index-schema.ts`, lists in `vocabulary.ts`).
   No free-text field may be added: her story must not be able to ride along.
6. The stamp ("on device" / "in cloud") comes from the SDK's `response.inferenceSource`, never from a guess.
7. Mandates are **test mode only**. No real payment, no real credentials.
8. Numbers in `eval/results.md` are measured, never estimated. Unmeasured rows say "not yet measured".

## Secrets
- Never read, print, paste or commit `.env.local` or any key. `.env*` is git-ignored except `.env.example`.
- Firebase web config values are public identifiers but still live only in `.env.local`.
- App Check debug tokens are for localhost only; never commit one.

## Commands (PowerShell)
| Command | Use |
|---|---|
| `npm run dev` | Dev server, http://localhost:3000 (mock backend unless `NEXT_PUBLIC_AI_BACKEND=firebase`) |
| `npm run check` | Typecheck + lint + unit tests. **Must pass before any change is called done.** |
| `npm run e2e` | Playwright: proves no image bytes leave during a search |
| `npm run export` | Static build into `out/` for Firebase Hosting |

Node must be >= 24.12.0 (the Firebase packages require it).

## Working rules
- Report the result of each step, say what is planned next, and make no edits until the user says "okay".
- Keep behaviour configurable via env (`src/lib/config.ts`) or Remote Config (`remoteConfig.ts`); no hardcoded tuning.
- Mark anything mock or placeholder as such in code and on screen.
- Git: give the user one chained single-line PowerShell command. No `Co-Authored-By: Claude` trailer in commits.
- After every change, confirm the current branch and give the test command.

## Known open items
See "Not done / open" in `PROJECT_CONTEXT.md` (live Firebase, Nano + image test on a real machine, real clips and
photos, measurements, deploy, shop-code clean-up).
