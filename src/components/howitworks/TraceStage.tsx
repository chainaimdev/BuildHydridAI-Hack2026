"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { TRACE_STEPS, type PacketAnim } from "./trace-steps";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

/**
 * The animated diagram. It is a DIAGRAM of the routing rules, not a reading of
 * a live request: the packet that travels, bounces off the barrier and crosses
 * to the cloud illustrates what router.ts and gate.ts do. The numbers beside it
 * (TraceReadout) are the measured part.
 *
 * Animation runs off a cancellation token rather than cleanup-per-timer, so a
 * step change, a pause or an unmount abandons an in-flight packet immediately —
 * including React's double-invoked effects in development.
 */
const SPEEDS = [1, 2, 0.5] as const;

export function TraceStage({ step, onStep }: { step: number; onStep: (n: number) => void }) {
  const notify = useToast();
  const svgRef = useRef<SVGSVGElement>(null);
  const packetRef = useRef<SVGGElement>(null);
  const tokenRef = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);

  const total = TRACE_STEPS.length;
  const current = TRACE_STEPS[step] ?? TRACE_STEPS[0];

  /** The refusal: flare the barrier, shake, and send the packet back. */
  const bounce = useCallback(
    (path: SVGPathElement, end: number, length: number, token: number) =>
      new Promise<boolean>((resolve) => {
        const packet = packetRef.current;
        const barrier = svgRef.current?.querySelector("#traceBarrier");
        const barrierText = svgRef.current?.querySelector("#traceBarrierText");
        barrier?.classList.add("fire", "animate-flare");
        barrierText?.classList.add("fire");
        packet?.classList.add("animate-shake");
        notify("Refused: a private image can never take a cloud-capable route.");

        setTimeout(() => {
          packet?.classList.remove("animate-shake");
          if (token !== tokenRef.current) return resolve(false);
          const duration = 460 / speed;
          const start = performance.now();
          const back = (now: number) => {
            if (token !== tokenRef.current) return resolve(false);
            const ratio = Math.min(1, (now - start) / duration);
            const point = path.getPointAtLength((1 - ratio) * end * length);
            packet?.setAttribute("transform", `translate(${point.x} ${point.y})`);
            if (ratio < 1) return requestAnimationFrame(back);
            packet?.classList.remove("on");
            resolve(true);
          };
          requestAnimationFrame(back);
        }, 520 / speed);
      }),
    [notify, speed],
  );

  /** Moves the packet along one path. Resolves false if cancelled. */
  const travel = useCallback((a: PacketAnim, token: number) => {
    return new Promise<boolean>((resolve) => {
      const path = svgRef.current?.querySelector<SVGPathElement>(`#${a.path}`);
      const packet = packetRef.current;
      if (!path || !packet) return resolve(true);

      const rect = packet.querySelector("rect");
      const text = packet.querySelector("text");
      const width = Math.max(46, a.label.length * 6.4 + 20);
      packet.dataset.kind = a.kind;
      if (text) text.textContent = a.label;
      rect?.setAttribute("x", String(-width / 2));
      rect?.setAttribute("width", String(width));
      packet.classList.add("on");

      const length = path.getTotalLength();
      const end = a.to ?? 1;
      const duration = a.ms / speed;
      const start = performance.now();

      const frame = (now: number) => {
        if (token !== tokenRef.current) return resolve(false);
        const ratio = Math.min(1, (now - start) / duration);
        const point = path.getPointAtLength(ratio * end * length);
        packet.setAttribute("transform", `translate(${point.x} ${point.y})`);
        if (ratio < 1) return requestAnimationFrame(frame);
        if (a.bounce) return bounce(path, end, length, token).then(resolve);
        resolve(true);
      };
      requestAnimationFrame(frame);
    });
  }, [speed, bounce]);

  // Paint the step, run its packets, then advance if playing.
  useEffect(() => {
    tokenRef.current += 1;
    const token = tokenRef.current;
    const svg = svgRef.current;
    const packet = packetRef.current;
    if (!svg) return;

    svg.querySelectorAll(".nd").forEach((n) => n.classList.remove("lit"));
    current.lit.forEach((id) => svg.querySelector(`#${id}`)?.classList.add("lit"));
    svg.querySelector("#tracePulse")?.classList.toggle("animate-ring", !!current.pulse);
    const barrier = svg.querySelector("#traceBarrier");
    barrier?.classList.remove("fire", "animate-flare");
    svg.querySelector("#traceBarrierText")?.classList.remove("fire");
    packet?.classList.remove("on");

    let cancelled = false;
    (async () => {
      for (const a of current.anim) {
        const ok = await travel(a, token);
        if (!ok || token !== tokenRef.current) return;
      }
      if (token !== tokenRef.current) return;
      if (!current.anim.some((a) => a.bounce)) packet?.classList.remove("on");
      if (!playing) return;
      await new Promise((r) => setTimeout(r, 700 / speed));
      if (cancelled || token !== tokenRef.current) return;
      if (step < total - 1) onStep(step + 1);
      else setPlaying(false);
    })();

    return () => {
      cancelled = true;
      tokenRef.current += 1;
    };
  }, [step, playing, speed, current, travel, onStep, total]);

  const atEnd = step === total - 1;

  return (
    <div className="trace rounded-card border border-border bg-surface px-[18px] pb-2.5 pt-[18px] shadow-card">
      <svg ref={svgRef} viewBox="0 0 904 452" xmlns="http://www.w3.org/2000/svg" role="img"
        aria-label="Diagram of hybrid inference routing: the buyer's photo stays on her laptop, only the seller's public clip crosses to the cloud">
        <defs>
          <filter id="traceGlow" x="-45%" y="-45%" width="190%" height="190%">
            <feGaussianBlur stdDeviation="2.6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <marker id="traceArrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" fill="currentColor" />
          </marker>
        </defs>

        {/* trust zones */}
        <rect className="zone-fill zf-dev" x="16" y="56" width="288" height="356" rx="14" />
        <rect className="zone z-dev" x="16" y="56" width="288" height="356" rx="14" />
        <text className="zlabel zl-dev" x="24" y="46">Buyer&apos;s laptop · Chrome</text>

        <rect className="zone-fill zf-ops" x="600" y="56" width="288" height="150" rx="14" />
        <rect className="zone z-ops" x="600" y="56" width="288" height="150" rx="14" />
        <text className="zlabel zl-ops" x="608" y="46">Seller&apos;s shop · Chrome</text>

        <rect className="zone-fill zf-cld" x="600" y="238" width="288" height="148" rx="14" />
        <rect className="zone z-cld" x="600" y="238" width="288" height="148" rx="14" />
        <text className="zlabel zl-cld" x="614" y="254">Firebase AI Logic · cloud</text>

        {/* wires */}
        <g className="wire" markerEnd="url(#traceArrow)" color="currentColor">
          <path id="p1" d="M96 106 V112 H160 V118" />
          <path id="p2" d="M224 106 V112 H160 V118" />
          <path id="p3" d="M160 142 V154" />
          <path id="p4" d="M160 198 V212" />
          <path id="p5" d="M160 252 V264" />
          <path id="p6" d="M160 292 V304" />
          <path id="p7" d="M160 340 V352" />
          <path id="p11" d="M160 378 V380" />
          <path id="p8" d="M744 112 V132" />
          <path id="p9" d="M744 172 V262" />
        </g>
        <path className="wire ret" id="p10" d="M620 353 H450 V322 H270" markerEnd="url(#traceArrow)" color="currentColor" />
        <path className="wire blocked" id="pblock" d="M304 176 H440 V238" />

        {/* the refusal */}
        <path className="barrier" id="traceBarrier" d="M362 166 L382 186 M382 166 L362 186" />
        <text className="btxt" id="traceBarrierText" x="372" y="204" textAnchor="middle">refused · 0 B</text>
        <rect x="648" y="210" width="192" height="17" rx="8.5" fill="var(--paper)" />
        <text className="oktxt" x="744" y="222" textAnchor="middle">✓ public clip may cross</text>
        <text className="wlab" x="446" y="316" textAnchor="end">published index in</text>

        {/* buyer side */}
        <g className="nd" id="nPhoto">
          <rect x="40" y="74" width="112" height="32" rx="8" />
          <text className="t" x="96" y="89" textAnchor="middle">Her photo</text>
          <text className="s" x="96" y="100" textAnchor="middle">stays here</text>
        </g>
        <g className="nd" id="nWords">
          <rect x="168" y="74" width="112" height="32" rx="8" />
          <text className="t" x="224" y="89" textAnchor="middle">Her words</text>
          <text className="s" x="224" y="100" textAnchor="middle">English only</text>
        </g>
        <g className="nd" id="nGate">
          <rect x="50" y="118" width="220" height="24" rx="7" />
          <text className="t" x="160" y="134" textAnchor="middle">Classify + gate</text>
        </g>
        <g className="nd" id="nRouter">
          <polygon points="160,154 182,176 160,198 138,176" />
          <text className="t" x="160" y="180" textAnchor="middle" style={{ fontSize: "10px" }}>Router</text>
        </g>
        <g className="nd nano" id="nNano">
          <rect className="pulse" id="tracePulse" x="50" y="212" width="220" height="40" rx="9" />
          <rect x="50" y="212" width="220" height="40" rx="9" />
          <text className="t" x="160" y="231" textAnchor="middle">Gemini Nano 4</text>
          <text className="s" x="160" y="244" textAnchor="middle">ONLY_ON_DEVICE</text>
        </g>
        <g className="nd" id="nWish">
          <rect x="50" y="264" width="220" height="28" rx="8" />
          <text className="t" x="160" y="282" textAnchor="middle">Wish · fixed choices only</text>
        </g>
        <g className="nd" id="nMatch">
          <rect x="50" y="304" width="220" height="36" rx="8" />
          <text className="t" x="160" y="321" textAnchor="middle">Matcher</text>
          <text className="s" x="160" y="333" textAnchor="middle">CIEDE2000</text>
        </g>
        <g className="nd" id="nRes">
          <rect x="50" y="352" width="220" height="26" rx="8" />
          <text className="t" x="160" y="369" textAnchor="middle">Her matches</text>
        </g>
        <g className="nd" id="nMandate">
          <rect x="50" y="380" width="220" height="30" rx="8" />
          <text className="t" x="160" y="395" textAnchor="middle">AP2 mandates</text>
          <text className="s" x="160" y="405" textAnchor="middle">signed here · sent nowhere</text>
        </g>

        {/* seller + cloud */}
        <g className="nd" id="nClip">
          <rect x="620" y="78" width="248" height="34" rx="8" />
          <text className="t" x="744" y="94" textAnchor="middle">Public catalogue clip</text>
          <text className="s" x="744" y="106" textAnchor="middle">mp4 · public</text>
        </g>
        <g className="nd" id="nRouter2">
          <polygon points="744,132 764,152 744,172 724,152" />
          <text className="t" x="744" y="156" textAnchor="middle" style={{ fontSize: "10px" }}>Router</text>
        </g>
        <g className="nd cld" id="nCloud">
          <rect x="620" y="262" width="248" height="38" rx="9" />
          <text className="t" x="744" y="280" textAnchor="middle">Cloud Gemini</text>
          <text className="s" x="744" y="292" textAnchor="middle">gemini-3.5-flash-lite</text>
        </g>
        <g className="nd cld" id="nCheck">
          <rect x="620" y="306" width="248" height="24" rx="7" />
          <text className="t" x="744" y="322" textAnchor="middle">App Check token</text>
        </g>
        <g className="nd" id="nIndex">
          <rect x="620" y="340" width="248" height="26" rx="7" />
          <text className="t" x="744" y="357" textAnchor="middle">Published index</text>
        </g>

        <g className="packet" ref={packetRef}>
          <rect x="-34" y="-11" width="68" height="22" rx="6" />
          <text x="0" y="4" textAnchor="middle" />
        </g>
      </svg>

      <div className="mt-1.5 flex flex-wrap items-center gap-3 border-t border-border px-0.5 pb-1 pt-3.5">
        <Button
          variant="play"
          onClick={() => {
            if (playing) return setPlaying(false);
            if (atEnd) onStep(0);
            setPlaying(true);
          }}
        >
          {playing ? <Pause /> : atEnd ? <RotateCcw /> : <Play />}
          {playing ? "Pause" : atEnd ? "Play again" : "Play the trace"}
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Previous step"
          onClick={() => {
            setPlaying(false);
            onStep((step - 1 + total) % total);
          }}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Next step"
          onClick={() => {
            setPlaying(false);
            onStep((step + 1) % total);
          }}
        >
          <ChevronRight />
        </Button>
        <span className="font-mono text-[11px] text-muted-foreground">
          {String(step + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
        </span>
        <span className="h-[5px] min-w-[80px] flex-1 overflow-hidden rounded-full bg-subtle-hover">
          <span className="block h-full rounded-full bg-accent transition-[width] duration-[250ms]" style={{ width: `${((step + 1) / total) * 100}%` }} />
        </span>
        <Button variant="outline" size="sm" onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed as 1) + 1) % SPEEDS.length])} aria-label="Playback speed">
          {speed}×
        </Button>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-border px-0.5 pb-2 pt-3.5">
        {TRACE_STEPS.map((s, i) => (
          <button
            key={s.chip}
            type="button"
            aria-current={i === step ? "step" : undefined}
            onClick={() => {
              setPlaying(false);
              onStep(i);
            }}
            className={cn(
              "inline-flex items-center gap-[7px] rounded-full border px-2.5 py-1.5 text-[11px] transition-colors",
              i === step
                ? "border-accent bg-accent-soft text-primary"
                : i < step
                  ? "border-border text-foreground"
                  : "border-border text-idle hover:text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "grid size-[17px] place-items-center rounded-full text-[9.5px] font-semibold",
                i === step ? "bg-accent text-white" : i < step ? "bg-local text-white" : "bg-subtle-hover text-muted-foreground",
              )}
            >
              {i < step ? "✓" : i + 1}
            </span>
            {s.chip}
            <span
              className={cn(
                "rounded px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.5px]",
                s.where === "device" ? "bg-local-soft text-local-ink" : "bg-cloud-soft text-cloud-ink",
              )}
            >
              {s.where === "device" ? "Device" : "Cloud"}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
