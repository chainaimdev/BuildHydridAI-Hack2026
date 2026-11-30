/**
 * What the live bridge in the Web experience tab is showing.
 *
 * The bridge is a picture of the router, not a second router. Every state it
 * shows comes from one of two places:
 *   - a live event, raised by the chat or the console when something actually
 *     happened in this browser (a photo measured, a wish made, a call returned);
 *   - a replay step, read from TRACE_STEPS — the same eight-step story, with the
 *     same measured figures, that the How it works tab tells.
 * Nothing here decides where a request runs. That stays in decideRoute() and the
 * gate, behind ask().
 */
import { TRACE_STEPS } from "@/components/howitworks/trace-steps";

/** Nodes of the bridge diagram. */
export type BridgeNode = "photo" | "nano" | "wish" | "match" | "out" | "clip" | "cloud" | "index";

/** Wires, named by what they connect. */
export type BridgeWire =
  | "photo-nano"
  | "nano-wish"
  | "wish-match"
  | "match-out"
  | "clip-cloud"
  | "cloud-index"
  | "index-match"
  | "photo-gate";

/** "refused" is the gate turning something back at the device boundary. */
export type BridgeMode = "idle" | "on device" | "cloud" | "refused";

export interface BridgeState {
  mode: BridgeMode;
  /** Small caps line above the readout, e.g. "Live · 3" or "Replay · 4 / 8". */
  tag: string;
  title: string;
  detail: string;
  lit: BridgeNode[];
  wires: BridgeWire[];
  /** The refusal cross at the device boundary. */
  gate: boolean;
  /** Replay step index, or null while following live events. */
  step: number | null;
  /** How many live events this session, for the tag. */
  live: number;
}

export const IDLE_BRIDGE: BridgeState = {
  mode: "idle",
  tag: "Ready",
  title: "Use the chat or the console",
  detail: `This diagram follows what you actually do. Or press play for the ${TRACE_STEPS.length}-step story the How it works tab tells.`,
  lit: [],
  wires: [],
  gate: false,
  step: null,
  live: 0,
};

/** A live event: what happened, and which parts of the diagram it touched. */
export type BridgeEvent = Pick<BridgeState, "mode" | "title" | "detail"> &
  Partial<Pick<BridgeState, "lit" | "wires" | "gate">>;

export function applyLive(prev: BridgeState, e: BridgeEvent): BridgeState {
  const live = prev.live + 1;
  return {
    mode: e.mode,
    tag: `Live · ${live}`,
    title: e.title,
    detail: e.detail,
    lit: e.lit ?? [],
    wires: e.wires ?? [],
    gate: e.gate ?? false,
    step: null,
    live,
  };
}

/**
 * Which parts of the bridge each trace step lights, keyed by the step's chip so
 * a reordered or edited trace still lines up. A chip this table does not know
 * shows its words with no lights, rather than wrong ones.
 */
const STEP_VISUALS: Record<string, Pick<BridgeState, "lit" | "wires" | "gate"> & { mode?: BridgeMode }> = {
  Share: { lit: ["photo"], wires: [], gate: false },
  Classify: { lit: ["photo"], wires: [], gate: false },
  Route: { lit: ["photo"], wires: ["photo-gate"], gate: true, mode: "refused" },
  Nano: { lit: ["photo", "nano", "wish"], wires: ["photo-nano", "nano-wish"], gate: false },
  Video: { lit: ["clip"], wires: [], gate: false },
  Index: { lit: ["clip", "cloud", "index"], wires: ["clip-cloud", "cloud-index"], gate: false },
  Match: { lit: ["wish", "index", "match", "out"], wires: ["wish-match", "index-match", "match-out"], gate: false },
  Approve: { lit: ["out"], wires: [], gate: false },
};

export function replayStep(prev: BridgeState, i: number): BridgeState {
  const n = TRACE_STEPS.length;
  const step = TRACE_STEPS[((i % n) + n) % n];
  const v = STEP_VISUALS[step.chip] ?? { lit: [], wires: [], gate: false };
  return {
    mode: v.mode ?? (step.where === "cloud" ? "cloud" : "on device"),
    tag: `Replay · ${String(i + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}`,
    title: step.title,
    detail: step.caption,
    lit: v.lit,
    wires: v.wires,
    gate: v.gate,
    step: i,
    live: prev.live,
  };
}
