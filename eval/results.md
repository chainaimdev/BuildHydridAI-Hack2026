# Pudavai Match — evaluation results

Numbers here are published whatever they turn out to be (Design V3 §9). Rows marked
**not yet measured** need the real Gemini Nano, real seller clips and labelled reference
photos; nothing in this file is estimated.

## Automated (run on every `npm test` / `npm run e2e`)

| Claim | Evidence | Result (28 Nov 2026, this machine) |
|---|---|---|
| A private image only gets `ONLY_ON_DEVICE` | `tests/router.test.ts`, 1,728 combinations of toggle × task × Nano × network × consent × input size × RC | pass |
| No image goes to the cloud from the search tab | `tests/gate.test.ts` | pass |
| Her story cannot enter the wish | `tests/wish-schema.test.ts`, `tests/leak.test.ts` over the 20 stories in `stories.json` | pass — 0 personal details found in 20 wishes (plain-text path); every smuggled field rejected |
| Colour distance is correct | `tests/colour.test.ts`, 34 published CIEDE2000 pairs (Sharma, Wu, Dalal 2005) | pass — max \|error\| 4.95e-5 (data is given to 4 decimals) |
| Ranking is right on fixed cases | `tests/matcher.test.ts` | pass |
| Mandates verify; a changed cart fails | `tests/mandate.test.ts` | pass |
| No image bytes leave during a search | `tests/e2e/no-image-leaves.spec.ts` (Playwright, mock backend, Nano ready and no-Nano runs, plus a control that proves the recorder catches a leak) | pass — 0 non-GET requests, 0 image signatures |

## Measured (manual — not yet measured)

### 1. The wish is accurate
10 reference photos in `eval/photos/` (with permission), each labelled by someone who knows
sarees in `eval/labels.json` (`{ "<photo file>": { colours, fabric, borderType, motifs, zari } }`).
Run each photo through **Find a saree** with `NEXT_PUBLIC_AI_BACKEND=firebase` on a machine
where the Inspector shows Gemini Nano **Ready**; open each wish's JSON from the Approve step.

| Field | Correct / 10 |
|---|---|
| Body colour (exact name, or ΔE00 < 10 from the label's colour) | not yet measured |
| Fabric | not yet measured |
| Border type | not yet measured |
| Motifs (any overlap) | not yet measured |
| Zari | not yet measured |

### 2. The right saree is found
Same 10 photos against the published catalogue (10–15 real clips).

| Metric | Value |
|---|---|
| Top-1 | not yet measured |
| Top-3 | not yet measured |

### 3. On-device is fast enough
Latency of call A as shown in **How it works → Live call log** (SDK-reported source must be
`on_device`).

| Runs | Median | Min | Max |
|---|---|---|---|
| 10 | not yet measured | | |

### 4. Works offline and without Nano (manual, filmed)
- Wi-Fi off after the catalogue loaded: full search → not yet filmed
- Machine without the model: full search with manual chips → not yet filmed
