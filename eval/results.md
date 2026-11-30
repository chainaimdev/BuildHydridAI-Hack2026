# Heirloom Finder — evaluation results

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
| Match quality does not regress | `tests/match-quality.test.ts`, 9 wishes whose saree IS in the catalogue + 4 whose saree is NOT | pass — top-1 9/9, worst false match 37% (below the 45% threshold), 0 false confident |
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

### 2a. First real end-to-end run — measured, 1 photo
A shopper's own photograph of a saree that IS in the catalogue (the same saree as
`silk-weaver-4a5e8743-1`), run through **Find a saree** on the dev machine, 30 Nov 2026,
`NEXT_PUBLIC_AI_BACKEND=firebase`, Gemini Nano **Ready**. One photo is not an accuracy
measurement — section 2 still needs its 10 labelled photos — but it is the first time the
whole path has been exercised on a real photo of a real catalogue saree, so it is recorded.

Crop handed to Nano: 552×618 px, 63.9 KB. Code measured 5 colours in CIELAB before any model
ran; the dominant one covered 44% of the crop and sat ΔE00 8.5 from `navy`.

| | Before the 30 Nov changes | After |
|---|---|---|
| Wish returned by Nano | body blue, border gold, pallu **dark red**, fabric silk, border **plain**, motifs none, zari yes | body blue, border gold, pallu **blue**, fabric silk, border **zari**, motifs none, zari yes |
| Top-1 | correct, but by 1 point (47% vs 46%) | correct, by 26 points |
| Score of the correct saree | **47%** | **83%** |
| Runners-up | 46%, 46%, 38% | 57%, 57%, 48% |
| `inferenceSource` / bytes sent | `on_device` / 0 B | `on_device` / 0 B |

Two of Nano's errors disappeared after the instruction in `compile-wish.ts` was tightened
(prefer `unsure`; do not name a colour that is not visible; a zari border has a base colour and
metallic thread, so it is not `plain`). `borderType` alone is worth ~18 points, being half the
label weight. The remaining gap is `motifs: none` — Nano still does not report the woven peacocks
and stripes. That costs nothing in score (empty fields are skipped) but it halves the separation
from the other sarees: with `peacock, stripes` in the wish the runner-up drops from 61% to 49%.

Not yet measured from this run: whether the wish is *correct* field by field against an expert
label (section 1), and anything about photos of sarees that are NOT in the catalogue.

### 2b. Matcher change of 30 Nov — before and after
`tests/match-quality.test.ts` over 13 wishes (9 whose saree is in the catalogue, 4 whose saree is
not). The negatives exist so that a change cannot win by making everything match everything.

| Metric | Before | After |
|---|---|---|
| Top-1 accuracy | 7/9 | **9/9** |
| Mean score of the correct saree | 76.9% | **80.0%** |
| Worst score given to a saree that is not in the catalogue | 46.0% | **37.0%** |
| False confident (≥ 45%, the no-good-match threshold) | 1/4 | **0/4** |
| Separation (mean correct − worst false) | 30.9 pts | **43.0 pts** |

What changed: colour similarity is now a weighted mean by role
(`DEFAULT_ROLE_WEIGHTS` body 0.6 / border 0.25 / pallu 0.15) instead of a plain mean, and
`reconcileWish()` withdraws a `borderType` the model contradicted itself on (`zari: yes` with
`borderType: plain`) rather than scoring it a miss. One case moved **down**: a fully correct
blue-silk wish went 89% → 84%, because weighting the body more makes the score track the main
colour's real agreement (the crop's Lab is ΔE 7.4 from the clip's) instead of being lifted by an
exact accent match. Ranking is unaffected.

### 2c. Palette centre-crop fraction — measured, 30 Nov
An entry's palette is measured from the centre of its frame at `bestSec`, to keep the cloth the
saree is lying on out of the colours. At the original 0.6 the crop also removed the **zari
borders**, which on a saree laid flat sit at the edges: the published palette for
`silk-weaver-4a5e8743-1` contained **no gold at all** (every b\* negative) although gold zari
covers much of the saree. A wish saying "border gold" therefore scored ΔE00 41.6 against it —
the model was right and the palette had nothing gold to match.

Measured by re-running the real `measurePalette` over the real frame at `bestSec` for all four
entries, at the same 640 px width the indexer uses, then re-running the 13 cases of
`tests/match-quality.test.ts` against each variant.

| Crop | Top-1 | Mean correct | Worst false match | False confident | "30 Nov run" | "border read as gold" |
|---|---|---|---|---|---|---|
| 0.60 (was) | 9/9 | 83.1% | 37.0% | 0/4 | 73% | 70% |
| 0.70 | 9/9 | 84.0% | 37.0% | 0/4 | 76% | 73% |
| **0.80 (now)** | **9/9** | **85.8%** | **39.0%** | **0/4** | **82%** | **81%** |
| 0.90 | 9/9 | 85.8% | 39.0% | 0/4 | 82% | 80% |
| 1.00 | 9/9 | 85.7% | 39.0% | 0/4 | 81% | 80% |

0.8 is the first fraction at which gold clears the 4% border share in `MIN_SHARE`; below it the
border colour cannot be matched at all. Widening past 0.8 buys nothing and keeps adding
background — at 1.0 the background beige is the second largest cluster (30.7%) and the saree's
own blue falls to 22.2%, close to the 18% a body colour needs. The worst false match rises 2
points (37% → 39%) and stays below the 45% no-good-match threshold; no ranking changes.

Set by `NEXT_PUBLIC_PALETTE_CROP` (default 0.8).

**Control for this measurement:** re-measuring at the old 0.6 reproduced the committed palettes
for three of the four entries to within ΔE00 1.0–1.6, so the pipeline is faithful.
`kanchi-88939d11-2` drifted ΔE00 9.6 and found 2 clusters where the committed palette has 3 —
`ffmpeg -ss 7` and the browser's `currentTime = 7` do not necessarily land on the same frame.

**This changes indexing only.** The four published entries were measured at 0.6 and keep those
palettes until the clips are re-indexed through the Seller tab; the figures above are what the
catalogue *would* score once they are.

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
