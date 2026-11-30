# Heirloom Finder — #BuildHybridAI 2026

**Live demo: https://buildhybridai-2026-53599.web.app** — desktop Chrome 139+ with the Prompt API flag
(see Firebase setup below). Without the on-device model the search still completes using manual chips,
and no photo ever leaves the device either way.

Find the saree you remember from a private photo and a few words.
**Gemini Nano on her laptop** turns the photo and words into a short *wish* made only of fixed choices.
**Cloud Gemini via Firebase AI Logic** indexes sellers' *public* videos (which saree appears at which second).
Plain code matches the two, opens each seller clip at its best second, and her approval becomes a signed
**test-mode** mandate. Her photo never leaves the device.

Tabs: **Web experience · Admin · Buyer · How it works.** The app opens on Web experience. Desktop Chrome only (Gemini Nano is not in phone browsers).

## Reused code (disclosure)

Built on the team's **HybridCart AI shell** (`hybrid-ai-shell` v1.1 + the v1.2 setup fixes): the router, consent
dialog, App Check setup, Firebase AI Logic adapter, Inspector, top bar and static export are reused. The shell's
shopping tabs (`shop-request`, `spec-compare`, `profile`, `src/lib/shop`, `components/shop`) have been deleted.
Everything under `src/lib/pudavai`, `src/lib/vision`, `src/lib/mandate`, the three
new modules and their components is new. The colour maths, frames, matcher and mandate code were written fresh
for this repo (the earlier "Pudavai zip" was not available).

## Run

Needs **Node 24.12 or newer** (`@firebase/*` requires it; `npm install` fails on older Node)
and **desktop Chrome** for the on-device model.

```powershell
npm install
Copy-Item .env.example .env.local    # then fill in the Firebase section (see below)
npm run dev                          # http://localhost:3000
```

The app runs on real Firebase AI Logic by default. Without the Firebase web config in `.env.local`
the sign-in screen names the environment variables that are missing and refuses to continue — there is
no mock fallback in the shipped app. The one exception is `npm run e2e`, which forces a deterministic
test double so the network test needs no Firebase project and no Gemini Nano.

| Script | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run check` | Typecheck + lint + unit tests |
| `npm test` | Unit tests (`node:test`): router, gate, schemas, leak eval, colour, matcher, mandates, shell tests |
| `npm run e2e` | Playwright network test: builds with the mock backend and serves on port 3100 |
| `npm run build` / `npm start` | Production server |
| `npm run export` | Static site in `out/` for Firebase Hosting (works on Windows and Unix shells) |

First time only for `npm run e2e`: `npx playwright install chromium`.

## Firebase setup (required, manual, in the Firebase console)

1. Create a Firebase project and a web app; enable **Firebase AI Logic** (Gemini Developer API).
2. Enable **App Check** with a **reCAPTCHA Enterprise** site key. The key is required even with the debug token:
   without it App Check is not initialised at all.
3. Fill `.env.local` with the web config and the site key, then restart `npm run dev`
   (`NEXT_PUBLIC_AI_BACKEND` is already `firebase`; set it to `mock` only for `npm run e2e`).
4. With `NEXT_PUBLIC_APPCHECK_DEBUG=true`, copy the debug token from the browser console into
   Firebase console → App Check → Manage debug tokens (localhost only).
5. Desktop **Chrome 139+**: enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, restart Chrome.
   Then open the Buyer tab and click **Download model** (it must be a click; the first download can take minutes).

## The two AI calls

| | Call A — compile the wish | Call B — index a seller video |
|---|---|---|
| Module | `src/modules/saree-search.tsx` | `src/modules/catalogue-index.tsx` |
| `ask()` input | instruction + her words + cropped JPEG; `dataClass: private_image`; schema `wish` | instruction + MP4; `dataClass: public_video`; schema `index` |
| Router | `ONLY_ON_DEVICE`, whatever the toggle or consent | `ONLY_IN_CLOUD` |
| Adapter | `generateContent(parts)`; `onDeviceParams.promptOptions.responseConstraint` = wish schema | `generateContent(parts)`; `inCloudParams.generationConfig.responseSchema` = index schema |
| Network | none | HTTPS to Firebase AI Logic with the App Check token |
| No local model | router blocks `nano_unavailable`; manual chips, no AI call | not affected |
| Offline | works | router blocks `cloud_offline`; the loaded index still works |

Both calls go through the shell's `ask()` → `decideRoute()` → gate → `AIService.generate()`, so the Inspector, the
history and the stamps work for them unchanged. The stamp shows the SDK's `response.inferenceSource`, not the mode asked.

## Privacy rules, each with a test

| Rule | Where | Test |
|---|---|---|
| A private image only reaches a model created with `ONLY_ON_DEVICE` | `router.ts` (`deviceOnlyClass`) | `tests/router.test.ts` — all 1,728 combinations |
| Any cloud-capable request with an image, or non-text from the search tab, is refused | `src/lib/pudavai/gate.ts`, called in `ask()` | `tests/gate.test.ts` |
| The wish has no free-text field | `wish-schema.ts` (schema + strict validator) | `tests/wish-schema.test.ts`, `tests/leak.test.ts` |
| The stamp shows `inferenceSource` from the response | `components/common/Stamp.tsx` | e2e checks `data-source` |
| With no local model the search completes and sends no image | `saree-search.tsx` manual path | `tests/e2e/no-image-leaves.spec.ts` |

Private requests are written to the run history as their purpose only (no text, not even redacted).
Her words go to the cloud only if Remote Config `pudavai_allow_cloud_words` is true (default false), and then
only with consent, redacted, and never with the photo.

## Matching

`src/lib/pudavai/matcher.ts`: weighted mean over the fields she set (colour 0.55, labels 0.35, zari 0.10, renormalised;
"unsure" is skipped). Colour score = `exp(-ΔE00 / tau)` against the entry's palette measured on the frame at `bestSec`
(a palette colour counts for the body at ≥ 18 % coverage, for border/pallu at ≥ 4 %). "No good match" below 45 %.
These are starting values to tune on real clips. CIEDE2000 is checked against the 34 published Sharma et al. pairs.

## Publishing the catalogue

**Provenance of the published catalogue:** the four sarees currently published were filmed by us as sample
footage standing in for real sellers' clips, and the seller names are marked "(demo seller)" for that reason.
No real weaver's video or business name is used. The indexing path they went through is the real one —
cloud Gemini via Firebase AI Logic, `ONLY_IN_CLOUD`, App Check verified.


The operator indexes a clip on **Add a catalogue**, checks the labels and saves (IndexedDB, this browser). Search in
that browser uses it at once. To publish for everyone: **Download index.json** → replace
`public/catalogue/index.json`, copy the listed clips to `public/catalogue/clips/`, then `npm run export` and
`firebase deploy --only hosting` (`firebase.json` serves `out/`). Inline video is limited to 18 MB by default
(`NEXT_PUBLIC_MAX_VIDEO_MB`; Firebase's total request limit is 20 MB).

## Flags

| Flag | Where | Default |
|---|---|---|
| `NEXT_PUBLIC_APP_NAME` | `.env` | Heirloom Finder |
| `NEXT_PUBLIC_AI_BACKEND` | `.env` | `firebase`; `mock` is the e2e test double only |
| `NEXT_PUBLIC_MAX_FRAMES_TO_NANO` | `.env` | 1 |
| `NEXT_PUBLIC_CROP_MAX_PX` | `.env` | 768 |
| `NEXT_PUBLIC_FRAME_STEP_SEC` | `.env` | 1 |
| `NEXT_PUBLIC_TEST_MODE_MANDATE` | `.env` | always true in this build |
| `NEXT_PUBLIC_MAX_VIDEO_MB` | `.env` | 18 |
| `ai_cloud_model` | Remote Config | `gemini-3.5-flash-lite` |
| `pudavai_colour_tau` / `pudavai_top_k` / `pudavai_allow_cloud_words` | Remote Config | 14 / 5 / false |

## Status — what is real vs placeholder

| Piece | Status |
|---|---|
| Router rules, gate, schemas, validator, matcher, colour, frames/crop, mandates, four tabs | Real, tested |
| AI adapter (`ai.firebase.ts`) with parts and schemas | Real, and run against the live project: on-device wish (Gemini Nano 4, `inferenceSource = on_device`, 0 B sent) and cloud indexing (`gemini-3.5-flash-lite`, `in_cloud`, App Check verified) |
| Test double (`ai.ts`) | Fixed wish / index, used only by `npm run e2e`; unreachable unless `NEXT_PUBLIC_AI_BACKEND=mock` is set explicitly, and every result is labelled "Mock output" |
| Mandates | Test mode: throwaway ECDSA P-256 keys generated in the browser; nothing is sent or charged |
| Auth, Firestore run store, Remote Config | Real. Anonymous Auth; run history in Firestore at `users/{uid}/runs` with an offline cache and owner-scoped `firestore.rules` (deployed); Remote Config with the compiled-in defaults as fallback |
| Evaluation numbers (accuracy, top-1/3, latency) | See `eval/results.md` — not yet measured |

## License

Apache-2.0 — see `LICENSE`.
