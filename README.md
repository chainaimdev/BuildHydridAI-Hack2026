# Wishwoven

**Find the saree you remember, from a photo you never have to share.**

A shopper points at a saree in her own photograph and says a few words about it. Gemini Nano, running in her
Chrome, turns the photo and the words into a short *wish* built only from fixed list values. Cloud Gemini
indexes sellers' public videos into a catalogue with timestamps. Plain code matches the two and opens each
seller's clip at the second the saree is clearest. Her photo never leaves her laptop.

Built for **#BuildHybridAI 2026**, on the Web (Chrome on desktop).

| | |
|---|---|
| **Live demo** | https://buildhybridai-2026-53599.web.app |
| **Demo video** (3 min) | https://www.youtube.com/watch?v=Y5WRdAjLqEI |
| **Testing** | No accounts, no credentials, no payment. [Test it](#test-it) below. |
| **Language** | English throughout — the interface, the on-device model and the cloud model |
| **License** | Apache-2.0 — see [LICENSE](LICENSE) |

The app is free to use and open to anyone with the link for the whole judging period. There is nothing to
install and nothing to sign up for.

## The idea

Every hybrid-inference demo puts the cheap, low-stakes work on the device and the heavy work in the cloud.
Wishwoven splits on *who owns the data* instead, and that inverts the usual arrangement: the small private
input — one woman's photograph of her own saree — is the thing pinned to the device, and the large public
input — a shop's promotional video — is the thing sent to the cloud. The expensive call goes up; the personal
one never can. Hybrid inference is not an optimisation here, it is the only architecture in which this
product can honestly exist.

## Who it is for

Indian handloom is sold through video. A weaver or a small shop in Kanchipuram, Chettinad or Chennai shoots a
30-second clip of a saree on a phone, posts it to WhatsApp or Instagram, and that clip *is* the catalogue —
unlabelled, unsearchable, often from a seller who cannot type a product description in English. On the other
side is a shopper who knows exactly what she wants and cannot describe it: she wants the saree her mother
wore, and what she has is a photograph of it.

Neither side can meet through a search box. Text search needs the seller to write labels they can't write,
and needs the shopper to name a weave, a border type and a zari grade she may not know the words for. Image
search would meet both — and would require her to upload a family photograph to a stranger's server.

Wishwoven matches the video to the photograph without either of those. The seller uploads a clip and writes
nothing. The shopper points at her own photo and says a few words. The photo stays on her laptop. For the
seller this makes an unlabelled video catalogue searchable for the first time; for the shopper it makes a
private memory usable without surrendering it.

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
  mode that was asked for. The call log shows "Mode asked" and "Source used" in adjacent columns, so a silent
  fallback would appear there as a mismatch.
- **Colour matching is maths, not a model.** CIEDE2000 in `src/lib/vision/colour.ts`, following Sharma, Wu and
  Dalal (2005), tested against their 34 published pairs to within 5e-5.
- **The awkward number is published too.** On-device latency is a median of 46.4 seconds over five runs on the
  dev machine. That is a usability problem and it is written down rather than tuned away.

## Test it

**Nothing to install, no credentials.** Open the demo and click "Continue anonymously".

### Sixty seconds

1. You land on **Web experience**: the shopper side and the seller side running next to each other, with a
   live trace of both AI calls in between. Start from one of the sample prompts, or click **use a sample
   photo** if you have no saree picture to hand.
2. For the full shopper flow, open the **Buyer** tab: Photo → Memory → Wish → Matches → Approve. Add a photo,
   drag a frame over the saree, type a line about what you remember, find matches.
3. Each result carries per-field scores you can expand ("Why this score, and the clip at *N*s") and a clip
   that opens at the second that saree looks clearest. An unrelated photo correctly returns **No good match** —
   the matcher refuses to guess below 45 percent.
4. Choose one and click **Approve and sign (test mode)**. Mandates are signed in your browser with throwaway
   keys; the payment mandate is shown, never sent. No money moves.

### Where to check the hybrid claim

- **Live call log**, on the **How it works** tab — "Mode asked" beside "Source used", taken from the SDK's
  `inferenceSource`, with latency and bytes sent on every row.
- **What leaves this device**, on the Buyer tab — bytes sent, and how many calls went to the cloud.
- **Inspector**, in the top bar — engine, data class, permission, redaction, bytes sent and latency for the
  last request, plus the routing decision that produced them.
- Or open DevTools → Network before a buyer search: zero uploads, no image request, no POST.

### The on-device half — two minutes, worth doing

The Prompt API is behind a Chrome flag, so this cannot be enabled from our side:

1. Desktop Chrome 139 or newer (`chrome://settings/help`).
2. Set `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` to **Enabled**.
3. Restart Chrome, then click **Download model** in the Buyer tab's "Private mode · Gemini Nano" row. The
   download must start from a click, and Chrome wants roughly 20 GB free before it will fetch the model.

**Please expect it to be slow:** median 46,435 ms over five measured runs, range 42.3 s to 69.2 s. It is not a
hang. The cause is not yet found and the number is published rather than tuned away — method in
`eval/results.md` §3.

**Without the flag the app still works end to end.** The badge reads "Not available", the wish is assembled
from manual chips with no AI call, and no photo leaves the device on either path. The cloud half (Admin tab)
is unaffected. The on-device run is shown end to end in the demo video.

### The cloud half

The **Admin** tab indexes a public MP4 with cloud Gemini through Firebase AI Logic, App Check verified. Four
sarees from three clips are already published — our own footage standing in for real sellers, labelled
"(demo seller)" — so the Buyer tab works without indexing anything first.

## The product

Four tabs, one shell. **Web experience** is the landing tab and runs both sides at once; **Admin** is the
seller's console; **Buyer** is the five-step shopper flow; **How it works** is the trace, the privacy rules
with the test behind each, and the flags in force. Every action in every tab goes through the same `ask()`,
router and gate, so nothing in the demo is a special path.

Thirteen palettes, remembered per visitor before first paint. Voice input is on-device only, with no cloud
fallback, and nothing touches the speech API until the mic is clicked. The Inspector is open to the visitor
at all times rather than hidden behind a developer mode: the product's argument is that you can check it, so
the means of checking is part of the product.

## Architecture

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

Firebase AI Logic is imported and called at runtime on both paths — `getGenerativeModel` with
`InferenceMode.ONLY_ON_DEVICE` for call A and `ONLY_IN_CLOUD` for call B, through the adapter in
`src/lib/firebase/ai.firebase.ts`.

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

## Run it yourself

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

`npm run check` and `npm run e2e` need no Firebase project and no Gemini Nano — `npm run e2e` forces a
deterministic test double, so the network test is reproducible on any machine. That is the quickest way to
verify the privacy claim from source.

The app itself uses real Firebase AI Logic by default; there is no mock fallback in the shipped build.
Without the web config in `.env.local` the sign-in screen names the missing variables and stops.

Firebase setup is manual and done once: a project with a web app, Firebase AI Logic on the Gemini Developer
API, App Check with a reCAPTCHA Enterprise site key, Anonymous Auth, and the Chrome flag above. Our App Check
site key is registered for the two Firebase Hosting domains and not for localhost, so a local run against
*our* project needs an App Check debug token registered from your own console — use the hosted demo for
evaluation and these scripts for the code.

### No secrets in this repository

Every environment file is git-ignored (`.env*` with `!.env.example`). `.env.example` ships variable names and
comments with empty values. The Firebase web config values are public client identifiers rather than secrets,
and no API key, service account, token or personal data is committed anywhere in this repo.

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

## Built during the submission period, and what came before

Wishwoven was conceived and built between **26 and 30 November 2026**, inside the submission period. Written
from scratch for this entry: everything under `src/lib/pudavai` (wish and index schemas, the controlled
vocabulary, the matcher, the gate, the catalogue store), `src/lib/vision` (CIEDE2000 colour maths, frame
sampling, cropping), `src/lib/mandate` (ECDSA signing over canonical JSON), `src/lib/stage`, all four tabs
and their components, the Firestore and Remote Config integration, and the whole evaluation suite in
`tests/` and `eval/`.

**Pre-existing work used, as disclosed:** the team's **HybridCart AI shell** (`hybrid-ai-shell` v1.1 plus the
v1.2 setup fixes), itself built for this hackathon by the same team. Reused from it: the inference router, the
consent dialog, the App Check setup, the Firebase AI Logic adapter, the Inspector, the top bar and the static
export configuration. Its shopping tabs were deleted. The router was then extended with the data-class
pinning this entry depends on, and the colour maths, frame handling, matcher and mandate code were written
fresh here.

**AI assistance:** Claude (Anthropic) was used to write, test and document the code, under review, and every
change was run before it was released.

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
