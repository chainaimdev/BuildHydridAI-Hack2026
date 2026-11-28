# PROJECT_CONTEXT — Pudavai Match (ground truth for future sessions)

Last updated: 28 Nov 2026. Source design: *Pudavai Match — Design V3.1 (grounded in the HybridCart shell code)*,
which updates *Design V3*.

## What this is
A copy of `hybrid-ai-shell` (v1.1 + v1.2 setup fixes) at `C:\SATHYA\CHAINAIM3003\mcp-servers\pudavai-match`.
The original shell at `...\hybridcart hari-hackathon ui\hybrid-ai-shell` is untouched.
Not a git repository yet.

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
- Tabs: `src/modules/{saree-search,catalogue-index,how-it-works}.tsx`, registered in `registry.ts`.
- Module UI state survives tab switches via `useModuleState` in the store.

## Verified facts (with source)
- firebase 13.4.0 ChromeAdapter: on-device inline types `image/jpeg`, `image/png` only; `promptOptions` passed to
  `session.prompt`; default `expectedInputs` text(en) + image. (node_modules/@firebase/ai/dist/esm/index.esm.js)
- Firebase docs: total request limit 20 MB; `video/mp4` supported; on-device token limit 9,216; Chrome 139+ with the
  multimodal Prompt API flag. (firebase.google.com/docs/ai-logic/input-file-requirements, /hybrid/web/get-started)
- CIEDE2000 data: hajim.rochester.edu/ece/sites/gsharma/ciede2000/dataNprograms/ciede2000testdata.txt (stored in
  `tests/fixtures/`).

## Not done / open
- No live Firebase call has been made (needs the user's project, `.env.local`, App Check key, debug token).
- Gemini Nano image + `responseConstraint` behaviour unverified on a real machine (fallback: plain text mapped to lists).
- Real seller clips, reference photos and labels; `eval/results.md` measured rows.
- `.firebaserc`: create with `firebase use --add` once the project exists.
- Delete the unregistered shop code (`src/lib/shop`, `components/shop`, `modules/{shop-request,spec-compare,profile}`,
  `tests/match.test.ts`) in a later clean-up; the store still carries shop state for them.
