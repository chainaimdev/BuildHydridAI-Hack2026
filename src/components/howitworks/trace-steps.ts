/**
 * The eight steps of the hybrid-inference trace.
 *
 * EVERY figure here is measured and carries its source. Nothing is estimated,
 * per rule 8 in CLAUDE.md. Where this session has actually made the call, the
 * readout replaces the recorded value with the live one (see TraceReadout);
 * these are the fallbacks shown before that happens.
 *
 * Sources:
 *   on-device wish latency ... eval/results.md §3 (5 runs, 29 Nov 2026)
 *   cloud index latency/bytes  eval/results.md §3b (kanchi clip)
 *   routing + refusal reasons  src/lib/firebase/router.ts, src/lib/pudavai/gate.ts
 *   clip file sizes .......... public/catalogue/clips/
 *
 * Two figures the reference design asserted are NOT reproduced, because the
 * repo does not measure them: a "< 20 ms" match and a "< 50 ms" signing. They
 * read "not measured" until something measures them.
 */

export type PacketKind = "img" | "txt" | "wish" | "vid" | "idx" | "res";

export interface PacketAnim {
  /** id of the path in the diagram to travel along. */
  path: string;
  kind: PacketKind;
  label: string;
  ms: number;
  /** Stop short of the end (0-1); used for the refused route. */
  to?: number;
  /** Hit the barrier, flare, and come back. */
  bounce?: boolean;
}

export interface TraceStep {
  title: string;
  caption: string;
  /** Readout rail values. "—" where the field does not apply to this step. */
  dataClass: string;
  sdkMode: string;
  source: string;
  bytes: string;
  latency: string;
  /** When set, a matching call in this session's call log overrides bytes/latency/source. */
  liveCall?: "wish" | "index";
  /** Short label for the step chip. */
  chip: string;
  where: "device" | "cloud";
  /** Node ids to highlight. */
  lit: string[];
  pulse?: boolean;
  /** True once the public clip has crossed, for the "left the shop" meter. */
  sellerSent?: boolean;
  anim: PacketAnim[];
}

/** Recorded on 29 Nov 2026; shown until this session measures its own. */
export const RECORDED_LABEL = "recorded run · 29 Nov";

/** eval/results.md §3: median of 5 runs, on_device every time, 0 B every time. */
const WISH_LATENCY = "46.4 s median of 5";
/** eval/results.md §3b: kanchi clip, request body with the video base64-encoded. */
const INDEX_BYTES = "2.08 MB";
const INDEX_LATENCY = "11.9 s";
/** public/catalogue/clips/kanchi-88939d11.mp4 on disk. */
const CLIP_BYTES = "1.56 MB";

export const TRACE_STEPS: TraceStep[] = [
  {
    title: "Share what you have",
    caption:
      "She adds a photo of the saree she remembers, and a line of English if she wants. Nothing has been read yet — these are just parts waiting to be classified.",
    dataClass: "—",
    sdkMode: "—",
    source: "—",
    bytes: "0 B",
    latency: "—",
    chip: "Share",
    where: "device",
    lit: ["nPhoto", "nWords"],
    anim: [],
  },
  {
    title: "Classify, then inspect",
    caption:
      "gate.ts looks at the parts: one image, one line of text, from the search tab. The image is what makes this private_image — and that alone forbids any cloud-capable mode, before consent is ever consulted.",
    dataClass: "private_image",
    sdkMode: "—",
    source: "—",
    bytes: "0 B",
    latency: "—",
    chip: "Classify",
    where: "device",
    lit: ["nPhoto", "nWords", "nGate"],
    anim: [
      { path: "p1", kind: "img", label: "IMG", ms: 760 },
      { path: "p2", kind: "txt", label: "TXT en", ms: 620 },
    ],
  },
  {
    title: "Route — and refuse the cloud",
    caption:
      "router.ts pins the request to ONLY_ON_DEVICE. Watch the cloud route get tried and refused: the data class decides first, so turning cloud permission on would change nothing here.",
    dataClass: "private_image",
    sdkMode: "ONLY_ON_DEVICE",
    source: "—",
    bytes: "0 B",
    latency: "—",
    chip: "Route",
    where: "device",
    lit: ["nGate", "nRouter"],
    anim: [
      { path: "p3", kind: "img", label: "REQUEST", ms: 420 },
      { path: "pblock", kind: "img", label: "IMG", ms: 620, to: 0.42, bounce: true },
    ],
  },
  {
    title: "Run it right here",
    caption:
      "Gemini Nano 4 reads the crop and the English words on this laptop. It is slow — a median of 46.4 s across five recorded runs, from 42.3 s to 69.2 s — and that is the honest trade: the wait buys you zero bytes leaving.",
    dataClass: "private_image",
    sdkMode: "ONLY_ON_DEVICE",
    source: "on_device",
    bytes: "0 B",
    latency: WISH_LATENCY,
    liveCall: "wish",
    chip: "Nano",
    where: "device",
    lit: ["nRouter", "nNano", "nWish"],
    pulse: true,
    anim: [
      { path: "p4", kind: "img", label: "PROMPT", ms: 520 },
      { path: "p5", kind: "wish", label: "WISH", ms: 620 },
    ],
  },
  {
    title: "What the device cannot do",
    caption:
      "The on-device model reads text and images, not video. So the seller's clip has to take the other route — and because it is a public catalogue clip, it is allowed to.",
    dataClass: "public_video",
    sdkMode: "ONLY_IN_CLOUD",
    source: "—",
    bytes: CLIP_BYTES,
    latency: "—",
    chip: "Video",
    where: "cloud",
    lit: ["nClip", "nRouter2"],
    anim: [{ path: "p8", kind: "vid", label: "MP4", ms: 560 }],
  },
  {
    title: "Index it in the cloud",
    caption:
      "The clip goes to gemini-3.5-flash-lite with an App Check token and comes back as catalogue entries — colours, motifs, and the second each saree looks best at. This is the only crossing in the whole system. More bytes leave than the file holds: the request body carries the video base64-encoded, which costs about a third again.",
    dataClass: "public_video",
    sdkMode: "ONLY_IN_CLOUD",
    source: "in_cloud",
    bytes: INDEX_BYTES,
    latency: INDEX_LATENCY,
    liveCall: "index",
    chip: "Index",
    where: "cloud",
    lit: ["nRouter2", "nCloud", "nCheck", "nIndex"],
    sellerSent: true,
    anim: [
      { path: "p9", kind: "vid", label: "MP4", ms: 900 },
      { path: "p10", kind: "idx", label: "INDEX", ms: 1000 },
    ],
  },
  {
    title: "Compare, and show her",
    caption:
      "The wish and the catalogue meet on her laptop. Plain code, real colour distance, no model call — and still nothing has left her side.",
    dataClass: "—",
    sdkMode: "— (no model call)",
    source: "on_device (code)",
    bytes: "0 B",
    latency: "not measured",
    chip: "Match",
    where: "device",
    lit: ["nWish", "nMatch", "nRes"],
    sellerSent: true,
    anim: [
      { path: "p6", kind: "wish", label: "WISH", ms: 480 },
      { path: "p7", kind: "res", label: "MATCHES", ms: 560 },
    ],
  },
  {
    title: "Approve — the third place nothing leaves",
    caption:
      "Approve is not an AI call at all. Three AP2 records are built and signed right here with ECDSA P-256 over canonical JSON: the intent (her enum-only wish), the cart (entry, best second, price and a hash of the intent — signed by the seller, then counter-signed by her), and the payment mandate, which is hashed, displayed, and carries sent: false. This is where a shopper expects money and data to move. Neither does.",
    dataClass: "—",
    sdkMode: "— (no model call)",
    source: "WebCrypto, local",
    bytes: "0 B",
    latency: "not measured",
    chip: "Approve",
    where: "device",
    lit: ["nRes", "nMandate"],
    sellerSent: true,
    anim: [{ path: "p11", kind: "res", label: "MANDATES", ms: 420 }],
  },
];
