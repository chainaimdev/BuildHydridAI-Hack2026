# PROJECT_CONTEXT — Wishwoven (formerly Heirloom Finder; ground truth for future sessions)

Last updated: 30 Nov 2026 (night; final UI design below). Source design: *Pudavai Match — Design V3.1 (grounded in the HybridCart shell code)*,
which updates *Design V3*.

## What this is
A copy of `hybrid-ai-shell` (v1.1 + v1.2 setup fixes), now at
`C:\SATHYA\CHAINAIM3003\mcp-servers\CHAINAIMDEV\BuildHydridAI-Hack2026`
(earlier at `...\mcp-servers\pudavai-match`).
Git repo: `https://github.com/chainaimdev/BuildHydridAI-Hack2026` (branch `main`).
The original shell at `...\hybridcart hari-hackathon ui\hybrid-ai-shell` is untouched.

## Status (29 Nov 2026, 11:30 IST)
- Node 24.22.3 (Firebase packages need >= 24.12.0). `npm run check`: typecheck + lint clean, 86/86 tests pass.
- Code for Design V3.1 is in place (I0–I2). Remaining: live Firebase (I3), real data and measurements (I4),
  deploy, video and Devpost text (I5). Submission target Mon 30 Nov 22:00 IST; hard deadline Tue 1 Dec 03:30 IST.
- Live Firebase project exists and the first real calls have been made (see "Live Firebase" below).
  R1 in progress on branch `feat/real-firebase`: real Auth, Firestore run history and Remote Config are in,
  `npm run check` passes (86/86). The mock backend is still present as a fallback and is removed last.
- The two npm "install-scripts" warnings (`@firebase/util`, `protobufjs`) are left unapproved on purpose:
  `@firebase/util` only acts when `FIREBASE_WEBAPP_CONFIG` is set (App Hosting auto-init; we pass config
  ourselves), and `protobufjs` only prints a version-scheme warning.

## Decisions made with the user (28 Nov 2026)
- Build in a copy (`pudavai-match`, no spaces in the path), not in place.
- The Pudavai zip was not on disk: colour, frames, matcher and mandates were written fresh.
- Keep the shell's mock backend, clearly labelled, for local runs and tests; the Firebase path is complete.
- Playwright + Chromium installed for the network test.
- Public seller video does NOT need the cloud-consent toggle: the operator's "Index in the cloud" click is the
  explicit action and the data is public. Private image ignores consent entirely (always on device).

## v1.2 fixes applied
`check` script; `postinstall: next typegen` (fresh clones failed typecheck on `LayoutProps`); `.vscode/settings.json`
(workspace TypeScript); `overrides: @grpc/grpc-js 1.14.7` (cleared the 4 high `npm audit` findings from
`@firebase/firestore`); `export` script made cross-platform via `npm_lifecycle_event` in `next.config.ts`.

## Where things are
- Routing: `src/lib/firebase/router.ts` — `dataClass` applied before toggle/consent (`deviceOnlyClass`, `classFixesMode`).
- Gate + byte counts: `src/lib/pudavai/gate.ts`, called inside `ask()` in `src/state/hybrid-store.tsx`.
- Schemas/validators: `src/lib/pudavai/wish-schema.ts`, `index-schema.ts`; vocabulary in `vocabulary.ts`.
- Calls: `compile-wish.ts` (A), `build-index.ts` (B). Adapter: `src/lib/firebase/ai.firebase.ts` (models cached per
  mode|cloudModel|schema; firebase@13 Parts need a `type` tag, which the SDK strips before sending).
- Catalogue: `public/catalogue/index.json` (published, empty) + IndexedDB session entries (`catalogue-store.ts`).
- Tabs: `src/modules/{web-experience,catalogue-index,saree-search,how-it-works}.tsx`, registered in `registry.ts`
  in that order (Web experience is the landing tab). Web experience parts: `src/components/stage/`, `src/lib/stage/`.
- Module UI state survives tab switches via `useModuleState` in the store.

## Final UI design (30 Nov 2026, branch `feat/final-ui-design`)
Source: the user's final design file (index2-final.html). Only the UI changed; no backend file was edited.
- 13 palettes (was 5): `src/lib/theme.ts` + one block each in `globals.css`. The 5 old palettes were identical
  to the design's; the 8 new ones inherit the status colours (--local/--cloud/--danger) from rose.
- Tabs: Web experience · Admin (was "Seller"; module id unchanged) · Buyer · How it works. Help in the top bar
  opens How it works. The design's Phone experience tab was dropped by the user.
- Web experience: her chat (words → wish by code, labelled; "Read it with Nano" = real call A via `ask()` with the
  Buyer tab's module id), his console (stills measured locally, saved with `saveSessionEntries`, source
  `on_device_provisional`), and a bridge whose byte meters sum the session call log. Its Play/Prev/Next replays
  `trace-steps.ts` and is labelled as a replay.
- Voice: on-device only (`SpeechRecognition.available` + `processLocally`), no cloud fallback, and nothing touches
  the speech API until the mic is clicked (checking on page load crashed Playwright's headless shell).
- Kept from the code where the design differed: 8 trace steps (the design's own arrays have 8, its labels said 7);
  "not measured" for match and signing (the design's "< 20 ms" / "< 50 ms" are unmeasured).
- Name: renamed "Heirloom Finder" -> "Wishwoven" (1 Dec 2026; "Finder" dropped). Every screen reads appConfig.appName, so the
  visible name is NEXT_PUBLIC_APP_NAME (.env.local / .env.production.local override the code default in config.ts).
  Kept on purpose, invisible to users: npm package "heirloom-finder", theme storage key "heirloom.theme" (renaming it
  resets saved themes), "[Heirloom]" console prefixes and comments in backend files.
- Known effect: console stills saved in this browser are published by the Admin tab with a `still:` clip path and
  no video (thumbnails fall back to the palette). Filtering them out of publish is a later change.

## Verified facts (with source)
- firebase 13.4.0 ChromeAdapter: on-device inline types `image/jpeg`, `image/png` only; `promptOptions` passed to
  `session.prompt`; default `expectedInputs` text(en) + image. (node_modules/@firebase/ai/dist/esm/index.esm.js)
- Firebase docs: total request limit 20 MB; `video/mp4` supported; on-device token limit 9,216; Chrome 139+ with the
  multimodal Prompt API flag. (firebase.google.com/docs/ai-logic/input-file-requirements, /hybrid/web/get-started)
- CIEDE2000 data: hajim.rochester.edu/ece/sites/gsharma/ciede2000/dataNprograms/ciede2000testdata.txt (stored in
  `tests/fixtures/`).

## Live Firebase (verified 29 Nov 2026)
- Project `buildhybridai-2026-53599` (display "BuildHybridAI-2026"), Spark plan. Web app "saree-match-web".
  `.firebaserc` sets it as the default project.
- AI Logic: Gemini Developer API enabled; AI monitoring on.
- Auth: Anonymous provider enabled (automatic clean-up OFF).
- Firestore `(default)` created in **production mode (locked)**: until `firestore.rules` is deployed every
  client read and write is denied. Database location not yet confirmed in the console.
- Remote Config published with the 8 parameters, values identical to `REMOTE_CONFIG_DEFAULTS`
  in `src/lib/firebase/remoteConfig.ts`.
- App Check: reCAPTCHA Enterprise (Fraud Defense) key "saree-match-web-appcheck", Web type, domains
  `buildhybridai-2026-53599.web.app` and `buildhybridai-2026-53599.firebaseapp.com` (localhost not listed),
  checkbox challenge off, TTL 1 hour. A debug token is registered for localhost. **App Check is NOT yet enforced.**
- Gemini Nano on the dev machine: Chrome 158.0.8127.89 with `#prompt-api-multimodal-input` enabled;
  `LanguageModel.availability()` = `available`; device class Medium, VRAM 3967 MiB. The ~20 GB free-disk
  requirement was the blocker and had to be cleared before the model would download.
- First real on-device wish: Gemini Nano 4, SDK `inferenceSource` = `on_device`, data class `private_image`
  -> `ONLY_ON_DEVICE`, 0 bytes sent, no personal words in the wish. Measured latency on that machine:
  65,086 ms (first run) and 59,164 ms (second). Not yet optimised; measured, not estimated.
- Cloud path: with consent, `PREFER_ON_DEVICE` fell back to cloud `gemini-3.5-flash-lite` and App Check
  verified once the debug token was registered.

## Not done / open
- `firestore.rules` written but NOT yet deployed, so run history still cannot be read or written.
- Nano latency is 59-65 s on the dev machine and unexplained: crop size, schema size and session warm-up
  still to be measured.
- Chrome logs "No output language was specified" even though `DEVICE_CREATE_OPTIONS` in
  `src/lib/firebase/ai.firebase.ts` sets `expectedOutputs` to text/en. Cause not yet traced to the
  SDK's ChromeAdapter; do not 'fix' it by adding the option again.
- Real seller clips, reference photos and labels; `eval/results.md` measured rows.
- App Check is not enforced yet (Firebase AI Logic + Firestore, APIs tab). The localhost debug token was
  exposed in a chat screenshot and must be deleted and replaced before anything goes public.
- Delete the unregistered shop code (`src/lib/shop`, `components/shop`, `modules/{shop-request,spec-compare,profile}`,
  `tests/match.test.ts`) in a later clean-up. Deferred until after submission-critical work (29 Nov): it is not a
  delete-only change. It also touches `src/state/hybrid-store.tsx` (shop, orders, profile, compare state),
  `src/lib/firebase/firestore.ts` (order store), `src/components/shell/HistorySidebar.tsx` (orders list) and
  `src/lib/hybrid/types.ts`. The 4 redaction tests in `tests/match.test.ts` must move to their own file first,
  because `private-redact.ts` is still used by the store on cloud paths.
