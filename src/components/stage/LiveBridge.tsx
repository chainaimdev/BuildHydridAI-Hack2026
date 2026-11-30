"use client";

/**
 * The middle column of the Web experience tab: a live picture of what crossed
 * between her browser and the shop / the cloud.
 *
 * Geometry is the final design's (viewBox 0 0 340 290). Every label that states
 * a fact is fed in: the photo size, tau, the cloud model, the entry count and
 * both byte meters. The meters are sums over this session's call log, the same
 * records the Inspector and the How it works call log show, so they can only
 * move when a real AI call reported bytes.
 */
import type { ReactNode } from "react";
import { TRACE_STEPS } from "@/components/howitworks/trace-steps";
import { formatBytes } from "@/lib/pudavai/gate";
import { cn } from "@/lib/utils";
import type { BridgeNode, BridgeState, BridgeWire } from "./bridge-events";

export interface BridgeLabels {
  photo: string;
  match: string;
  clip: string;
  cloud: string;
  index: string;
}

export interface LiveBridgeProps {
  state: BridgeState;
  labels: BridgeLabels;
  /** Bytes that left her side this session (search calls). */
  leftPhone: number;
  /** Bytes that left the shop this session (index calls). */
  leftShop: number;
  playing: boolean;
  onPlay(): void;
  onPrev(): void;
  onNext(): void;
}

const CHIP_CLASS: Record<BridgeState["mode"], string> = {
  idle: "cld",
  "on device": "loc",
  cloud: "cld",
  refused: "blk",
};

function Node({
  id,
  state,
  kind,
  x,
  y,
  h,
  title,
  sub,
}: {
  id: BridgeNode;
  state: BridgeState;
  kind?: "loc" | "cld";
  x: number;
  y: number;
  h: number;
  title: string;
  sub: string;
}) {
  const on = state.lit.includes(id);
  const cx = x + 60;
  return (
    <g className={cn("nd", kind, on && "on")}>
      <rect x={x} y={y} width={120} height={h} rx={h > 30 ? 8 : 7} />
      <text className="t" x={cx} y={y + 14} textAnchor="middle">
        {title}
      </text>
      <text className="s" x={cx} y={y + h - (h > 30 ? 6 : 5)} textAnchor="middle">
        {sub}
      </text>
    </g>
  );
}

function Wire({ id, state, d, group = true }: { id: BridgeWire; state: BridgeState; d: string; group?: boolean }): ReactNode {
  const live = state.wires.includes(id);
  return group ? (
    <g className={cn("wire", live && "live")}>
      <path d={d} />
    </g>
  ) : (
    <path className={cn("wire", live && "live")} d={d} />
  );
}

export function LiveBridge({ state, labels, leftPhone, leftShop, playing, onPlay, onPrev, onNext }: LiveBridgeProps) {
  const n = TRACE_STEPS.length;
  const shown = state.step === null ? 0 : state.step + 1;

  return (
    <div className="bridge" data-testid="live-bridge">
      <div className="bhead">
        <div>
          <h3>Hybrid inference</h3>
          <p>live router · follows what you actually do</p>
        </div>
        <span className={cn("chip", CHIP_CLASS[state.mode])} aria-live="polite">
          {state.mode}
        </span>
      </div>

      <svg
        className="flow"
        viewBox="0 0 340 290"
        preserveAspectRatio="xMidYMid meet"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Live diagram of what crosses between the buyer's browser and the shop's cloud"
      >
        <rect className="znf" x="6" y="22" width="156" height="252" rx="12" fill="var(--sgb)" />
        <rect className="zn" x="6" y="22" width="156" height="252" rx="12" stroke="var(--sg)" />
        <text className="zl" x="14" y="15" fill="var(--sg)">
          Her browser
        </text>
        <rect className="znf" x="178" y="22" width="156" height="252" rx="12" fill="var(--syb)" />
        <rect className="zn" x="178" y="22" width="156" height="252" rx="12" stroke="var(--sy)" />
        <text className="zl" x="186" y="15" fill="var(--sy)">
          His shop · the cloud
        </text>
        <line x1="170" y1="22" x2="170" y2="274" stroke="var(--sr)" strokeWidth="1" strokeDasharray="3 5" opacity=".5" />

        <Wire id="photo-nano" state={state} d="M84 68 V86" />
        <Wire id="nano-wish" state={state} d="M84 118 V136" />
        <Wire id="wish-match" state={state} d="M84 166 V184" />
        <Wire id="match-out" state={state} d="M84 216 V234" />
        <Wire id="clip-cloud" state={state} d="M256 68 V86" />
        <Wire id="cloud-index" state={state} d="M256 118 V184" />
        <Wire id="index-match" state={state} d="M178 200 H84" group={false} />
        <Wire id="photo-gate" state={state} d="M136 53 H166" group={false} />

        <g>
          <path className={cn("gate", state.gate && "on")} d="M162 45 L176 59 M176 45 L162 59" />
          <text className={cn("gt", state.gate && "on")} x="169" y="76" textAnchor="middle">
            refused · 0 B
          </text>
        </g>

        <Node id="photo" state={state} x={16} y={38} h={30} title="Her photo" sub={labels.photo} />
        <Node id="nano" state={state} kind="loc" x={16} y={86} h={32} title="Gemini Nano" sub="ONLY_ON_DEVICE" />
        <Node id="wish" state={state} x={16} y={136} h={30} title="Her wish" sub="fixed choices" />
        <Node id="match" state={state} x={16} y={184} h={32} title="Matcher" sub={labels.match} />
        <Node id="out" state={state} x={16} y={234} h={30} title="Her matches" sub="ranked here" />
        <Node id="clip" state={state} x={196} y={38} h={30} title="Public clip" sub={labels.clip} />
        <Node id="cloud" state={state} kind="cld" x={196} y={86} h={32} title="Cloud Gemini" sub={labels.cloud} />
        <Node id="index" state={state} x={196} y={184} h={32} title="Catalogue" sub={labels.index} />
      </svg>

      <div className="mtr">
        <div className="a">
          <small>Left her browser</small>
          <strong data-testid="left-phone">{formatBytes(leftPhone)}</strong>
          <p>photo, words, wish</p>
        </div>
        <div className="b">
          <small>Left the shop</small>
          <strong data-testid="left-shop">{formatBytes(leftShop)}</strong>
          <p>public clip only</p>
        </div>
      </div>

      <div className="rd" aria-live="polite">
        <u>{state.tag}</u>
        <b>{state.title}</b>
        <p>{state.detail}</p>
      </div>

      <div className="tr">
        <button type="button" className="go" onClick={onPlay} aria-pressed={playing}>
          {playing ? "❚❚  Pause" : "▶  Play"}
        </button>
        <button type="button" onClick={onPrev} aria-label="Previous step">
          ◀
        </button>
        <button type="button" onClick={onNext} aria-label="Next step">
          ▶
        </button>
        <span className="no">
          {String(shown).padStart(2, "0")} / {String(n).padStart(2, "0")}
        </span>
        <span className="trk">
          <i style={{ width: `${(shown / n) * 100}%` }} />
        </span>
      </div>
    </div>
  );
}
