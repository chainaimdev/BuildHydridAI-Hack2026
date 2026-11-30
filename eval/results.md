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

## Measured (manual)

### 1. The wish is accurate — not yet measured
Needs 10 reference photos in `eval/photos/` (with permission), each labelled by someone who knows
sarees in `eval/labels.json` (`{ "<photo file>": { colours, fabric, borderType, motifs, zari } }`).
**Neither file exists yet**; this section describes the procedure, not work done.
Run each photo through **Find a saree** with `NEXT_PUBLIC_AI_BACKEND=firebase` on a machine
where the Inspector shows Gemini Nano **Ready**; open each wish's JSON from the Approve step.

| Field | Correct / 10 |
|---|---|
| Body colour (exact name, or ΔE00 < 10 from the label's colour) | not yet measured |
| Fabric | not yet measured |
| Border type | not yet measured |
| Motifs (any overlap) | not yet measured |
| Zari | not yet measured |

### 2. The right saree is found — not yet measured
Same 10 photos against the published catalogue. The published catalogue currently holds **4 sarees from
3 clips**, below the 10–15 this section assumes, so a top-1/top-3 figure from it would not mean much.

| Metric | Value |
|---|---|
| Top-1 | not yet measured |
| Top-3 | not yet measured |

### 3. On-device is fast enough — measured, and it is not
Latency of call A as shown in the Inspector (SDK-reported `inferenceSource` was `on_device` on every run,
`0 B sent` on every run). Measured 29 Nov 2026 on the dev machine (device class Medium, VRAM 3967 MiB,
Chrome 158.0.8127.89, Gemini Nano 4). Five runs, no warm-up, cold and warm mixed:

| Runs | Median | Min | Max |
|---|---|---|---|
| 5 | 46,435 ms | 42,259 ms | 69,152 ms |

Individual runs: 54,455 · 44,152 · 42,259 · 46,435 · 69,152 ms.

This is slow enough to be a real usability problem and is **not yet explained**. Candidates not yet ruled
out: crop size (`NEXT_PUBLIC_CROP_MAX_PX=768`), the size of the wish schema passed as `responseConstraint`,
and the absence of a warm session between runs. Published as measured rather than tuned away.

### 3b. Cloud indexing latency — measured
Call B, `gemini-3.5-flash-lite`, SDK-reported `inferenceSource = in_cloud`, App Check verified.

| Clip | Bytes sent | Latency |
|---|---|---|
| kanchi (1,636,762 B file) | 2,183,431 B | 11,890 ms |
| cotton (1,429,040 B file) | 1,906,467 B | 10,892 ms |

Bytes sent are the SDK request body with the video base64-encoded, which is why they exceed the file size
by roughly 4/3.

### 4. Works offline and without Nano (manual, filmed)
- Wi-Fi off after the catalogue loaded: full search → not yet filmed
- Machine without the model: full search with manual chips → not yet filmed
