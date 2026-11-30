# Wishwoven

**Find the saree you remember, from a photo you never have to share.**

A shopper points at a saree in her own photograph and says a few words about it. Gemini Nano, running in her
Chrome, turns the photo and the words into a short *wish* built only from fixed list values. Cloud Gemini
indexes sellers' public videos into a catalogue with timestamps. Plain code matches the two and opens each
seller's clip at the second the saree is clearest. Her photo never leaves her laptop.

Built for **#BuildHybridAI 2026**. Live demo: **https://buildhybridai-2026-53599.web.app**
(desktop Chrome 139+ with the Prompt API flag). Without the on-device model the search still finishes using
manual chips, and no photo leaves the device either way.

Tabs: **Web experience · Admin · Buyer · How it works.** The app opens on Web experience, which puts the buyer
chat, the seller console and a live trace of both calls side by side. Every action there goes through the same
`ask()`, router and gate as the Buyer and Admin tabs.

## What makes it different

- **Her photo cannot reach the cloud, and that is checked twice.** `src/lib/firebase/router.ts` pins anything
  marked `private_image` to `ONLY_ON_DEVICE` before the toggle, the consent setting or Remote Config get a
  say. Then `src/lib/pudavai/gate.ts` refuses any cloud-capable request that carries an image at all. The
  router is tested across all 1,728 combinations of toggle, task, Nano state, network, consent, input size
  and config.
- **Her story cannot ride along in the wish.** The wish and every catalogue entry are built only from the
  lists in `src/lib/pudavai/vocabulary.ts`: 30 colour names, 5 fabrics, 7 border types, 8 motifs, 3 zari
  values, 5 occasions. There is no free-text field anywhere in the schema, so a name, a place or a date has
  nowhere to sit.
- **The "on device" badge is the SDK's own word.** It comes from `response.inferenceSource`, never from the
  mode that was asked for. If the SDK ever fell back, the screen would say so.
- **Colour matching is maths, not a model.** CIEDE2000 in `src/lib/vision/colour.ts`, following Sharma, Wu and
  Dalal (2005), tested against their 34 published pairs to within 5e-5.
- **The awkward number is published too.** On-device latency is a median of 46.4 seconds over five runs on the
  dev machine. That is a usability problem and it is written down rather than tuned away.

## Architecture Diagram

The app has two sides that meet in the middle. The seller side sends a public video to the cloud to be
indexed; the buyer side reads a private photo on her own device, and neither side can borrow the other's
route. The seller side runs first, because a search needs a catalogue to score against. Every call on both
sides goes through one function, `ask()` in `src/state/hybrid-store.tsx`, so the router, the gate, the byte
counter and the history treat them the same way. The matching in the middle uses no model at all: plain
colour maths on her device decides which saree she meant.

```mermaid
flowchart LR
    subgraph BUYER["BUYER SIDE — Buyer tab"]
        direction LR
        B1["<b>6. Her private photo</b><br/>and a few words"]
        B2["<b>7. Cropped in the browser</b><br/>JPEG, 768 px"]
        B3["<b>8. Router: private_image</b><br/>pinned ONLY_ON_DEVICE<br/>gate blocks any cloud route"]
        B4["<b>9. Gemini Nano in Chrome</b><br/>wish schema, 0 bytes sent"]
        B5["<b>10. The wish</b><br/>fixed values, she confirms"]
        B1 --> B2 --> B3 --> B4 --> B5
    end

    subgraph SELLER["SELLER SIDE — Admin tab"]
        direction LR
        S1["<b>1. Public seller clip</b><br/>MP4, up to 18 MB"]
        S2["<b>2. Router: public_video</b><br/>pinned ONLY_IN_CLOUD"]
        S3["<b>3. Cloud Gemini</b><br/>Firebase AI Logic, App Check<br/>index schema"]
        S4["<b>4. Palette measured here</b><br/>frame at bestSec, CIELAB<br/>no model"]
        S5["<b>5. Published catalogue</b><br/>catalogue/index.json"]
        S1 --> S2 --> S3 --> S4 --> S5
    end

    subgraph BOTH["BOTH SIDES MEET — on her device"]
        direction LR
        M1["<b>11. Matcher, plain code</b><br/>CIEDE2000, no model"]
        M2["<b>12. Ranked sarees</b><br/>clip opens at bestSec"]
        M3["<b>13. Signed mandate</b><br/>test mode, nothing charged"]
        M1 --> M2 --> M3
    end

    RUNS[("Firestore run history<br/>private runs: purpose only")]

    S5 --> M1
    B5 --> M1
    M3 -.-> RUNS

    style SELLER fill:#f6f1e7,stroke:#b9a77c
    style BUYER fill:#eef2fa,stroke:#8aa2c8
    style BOTH fill:#eaf6ee,stroke:#7fb894
    style RUNS fill:#f3f3f3,stroke:#aaaaaa
```

## The two AI calls

| | Call A — compile the wish | Call B — index a seller video |
|---|---|---|
| Built in | `src/lib/pudavai/compile-wish.ts` | `src/lib/pudavai/build-index.ts` |
| Sent | instruction, her words, cropped JPEG | instruction, the MP4 |
| Data class | `private_image` | `public_video` |
| Route | `ONLY_ON_DEVICE`, whatever the toggle or consent | `ONLY_IN_CLOUD` |
| Schema held by | `promptOptions.responseConstraint` on device | `generationConfig.responseSchema` in the cloud |
| Network | none | HTTPS to Firebase AI Logic with the App Check token |
| No local model | manual chips, no AI call at all | not affected |
| Offline | works | blocked; the catalogue already loaded still works |

## Privacy rules, each with a test

| Rule | Where | Test |
|---|---|---|
| A private image only ever reaches a model created with `ONLY_ON_DEVICE` | `router.ts` `deviceOnlyClass()` | `tests/router.test.ts`, 1,728 combinations |
| A cloud-capable request with an image, or anything but text from the search tab, is refused | `gate.ts`, called inside `ask()` | `tests/gate.test.ts` |
| The wish has no free-text field | `wish-schema.ts`, schema plus a strict validator | `tests/wish-schema.test.ts`, `tests/leak.test.ts` over 20 stories |
| With no local model the search still finishes and sends no image | `saree-search.tsx` manual path | `tests/e2e/no-image-leaves.spec.ts` |

Her words go to the cloud only if Remote Config `pudavai_allow_cloud_words` is true, which it is not by
default, and then only with consent, redacted, and never together with the photo.

## Matching

`src/lib/pudavai/matcher.ts` scores only the fields she actually set, so `unsure` costs nothing. Inside the
colour score the roles are weighted by how much of the saree they are: body 0.6, border 0.25, pallu 0.15. A
measured palette colour counts for the body at 18 percent coverage or more, and for a border or pallu at 4
percent. Below a best score of 45 percent the screen says there is no good match instead of guessing.

The centre-crop fraction used to measure a palette is 0.8, and that number was chosen by measurement, not
taste: tighter and the zari borders at the edges of a saree laid flat are cropped away, so a gold border
cannot be matched at all; looser and the cloth underneath becomes a colour of its own. Full working in
`eval/results.md`.

## Run it

Needs **Node 24.12 or newer** and desktop Chrome for the on-device model.

```powershell
npm install
Copy-Item .env.example .env.local    # then fill in the Firebase section
npm run dev                          # http://localhost:3000
```

| Script | What it does |
|---|---|
| `npm run check` | Typecheck, lint and the unit tests |
| `npm test` | `node:test`: router, gate, schemas, leak, redaction, colour, matcher, match quality, mandates |
| `npm run e2e` | Playwright: proves no image bytes leave during a search |
| `npm run export` | Static build into `out/` for Firebase Hosting |

The app uses real Firebase AI Logic by default. Without the web config in `.env.local` the sign-in screen
names the missing variables and stops; there is no mock fallback in the shipped app. The one exception is
`npm run e2e`, which forces a deterministic test double so the network test needs no Firebase project and no
Gemini Nano.

Firebase setup is manual and done once: a project with a web app, Firebase AI Logic on the Gemini Developer
API, App Check with a reCAPTCHA Enterprise site key, Anonymous Auth, and
`chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` enabled in Chrome 139+. The model download has
to start from a click.

## What is real, and what is measured

| Piece | State |
|---|---|
| Router, gate, schemas, validators, matcher, colour, frames and crop, mandates, four tabs | Real and tested |
| Firebase AI Logic adapter | Real, run against the live project: on-device wish with `inferenceSource = on_device` and 0 bytes sent, cloud indexing with App Check verified |
| Auth, Firestore run history, Remote Config | Real. Anonymous Auth, runs at `users/{uid}/runs` behind owner-scoped rules, Remote Config with compiled-in defaults as the fallback |
| Mandates | Test mode only. Throwaway ECDSA P-256 keys made in the browser, nothing sent or charged |
| Published catalogue | 4 sarees from 3 clips. The footage is ours, standing in for real sellers, and the names say "(demo seller)" |
| Ranking quality | Measured on 13 cases against the published palettes: top-1 9 of 9, mean score of the correct saree 80 percent, worst score for a saree that is not in the catalogue 37 percent |
| On-device latency | Measured and not good: median 46,435 ms over 5 runs. Cause not yet found |
| Wish accuracy, top-1 and top-3 against labelled photos | Not yet measured. Needs 10 reference photos and expert labels |

Everything above is in `eval/results.md`, with the method next to each number.

## Reused code

Built on the team's **HybridCart AI shell** (`hybrid-ai-shell` v1.1 plus the v1.2 setup fixes). Reused from it:
the router, the consent dialog, the App Check setup, the Firebase AI Logic adapter, the Inspector, the top bar
and the static export. Its shopping tabs were deleted. Everything under `src/lib/pudavai`, `src/lib/vision`
and `src/lib/mandate`, and the four tabs and their components, is new for this entry. The colour maths,
frame handling, matcher and mandate code were written fresh here.

Claude (Anthropic) was used to write, test and document the code, under review, and every change was run
before it was released.

## Built with

| Where | What |
|---|---|
| App | Next.js 16.4.6, React 19.3, TypeScript 5, Tailwind CSS 4.3.3 |
| AI | `firebase` 13.4.0 — Firebase AI Logic hybrid inference, Gemini Nano on device, `gemini-3.5-flash-lite` in cloud |
| Firebase | Anonymous Auth, Firestore, Remote Config, App Check with reCAPTCHA Enterprise, Hosting |
| UI | Radix primitives, `lucide-react`, `geist`, `class-variance-authority` |
| Signing | WebCrypto ECDSA P-256 over canonical JSON |
| Tests | `node:test`, Playwright |

## License

Apache-2.0 — see [LICENSE](LICENSE).
