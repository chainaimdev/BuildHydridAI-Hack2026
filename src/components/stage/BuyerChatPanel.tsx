"use client";

/**
 * Her side of the Web experience tab: a chat window.
 *
 * Same pipeline as the Buyer tab, never a copy of it:
 *   - a dropped photo opens in PhotoFramer (the Buyer tab's framer); she frames the saree,
 *     and only that framed part is measured (measurePalette) and given to Nano;
 *   - her words become a wish instantly by code (manualWish), labelled as such:
 *     no model runs for that step;
 *   - "Read it with Nano" makes the real call A through ask(), with the Buyer
 *     tab's module id and dataClass "private_image", so the router pins it to
 *     ONLY_ON_DEVICE and the gate applies the search tab's rules. Its badge is the
 *     SDK's inferenceSource, never a guess (CLAUDE.md rule 6);
 *   - ranking is rankEntries() over the real catalogue.
 * Messages are rendered as React elements; nothing she types is injected as HTML.
 */
import { useEffect, useRef, useState, type DragEvent } from "react";
import type { CatalogueEntry, InferenceSource, PaletteColour, Wish } from "@/lib/hybrid/types";
import { useHybrid, useModuleState, type RunError } from "@/state/hybrid-store";
import { SEARCH_MODULE_ID, formatBytes } from "@/lib/pudavai/gate";
import { finaliseWish, interpretWishReply, manualWish, wishParts } from "@/lib/pudavai/compile-wish";
import { parseWishText } from "@/lib/pudavai/wish-schema";
import { rankEntries, type Ranking } from "@/lib/pudavai/matcher";
import { measurePalette, nearestColourName } from "@/lib/vision/colour";
import type { CroppedImage } from "@/lib/vision/crop";
import { appConfig } from "@/lib/config";
import { cn } from "@/lib/utils";
import { BUYER_SAMPLE_PHOTO, fileFromUrl } from "@/lib/stage/samples";
import { PhotoFramer } from "@/components/search/PhotoFramer";
import { MatchList } from "@/components/search/MatchList";
import { ApproveSheet, type Mandates } from "@/components/search/ApproveSheet";
import { useOnDeviceSpeech } from "@/lib/stage/voice";
import type { BridgeEvent } from "./bridge-events";

/** Same purpose string as the Buyer tab, so the How it works trace picks up this call as its live "wish" figure. */
const NANO_PURPOSE = "Wish from photo (on-device)";

type BadgeKind = "loc" | "cld" | "blk";
interface ChatMsg {
  id: string;
  who: "ai" | "me";
  badge?: { k: BadgeKind; t: string };
  text?: string;
  photo?: { url: string; caption: string };
}

/** Module-state key of her chat. The tab's data card reads it too. */
export const WEB_CHAT_KEY = "web-experience:chat";

export interface WebChatState {
  messages: ChatMsg[];
  text: string;
  crop: CroppedImage | null;
  palette: PaletteColour[];
  wish: Wish | null;
  /** What made the current wish: code on this device, or the SDK's inferenceSource for a Nano call. */
  wishSource: "code" | InferenceSource | null;
  /** The latest ranking, shown with the Buyer tab's own MatchList. */
  ranking: Ranking | null;
  chosenId: string | null;
  /** Test-mode mandates signed by the Buyer tab's own ApproveSheet. */
  mandates: Mandates | null;
}

const SAY = [
  { label: "blue silk, gold zari", text: "amma's blue silk, gold zari border, peacock and stripes on the pallu" },
  { label: "green with magenta pallu", text: "deep green kanchi silk with a magenta pallu" },
  { label: "cream cotton, temple border", text: "cream cotton saree with a temple border" },
];

const INITIAL: WebChatState = {
  messages: [
    {
      id: "hello",
      who: "ai",
      badge: { k: "loc", t: "on this device" },
      text: "Tell me what you remember about the saree, or drop a photo of it. A photo is read here and never uploaded.",
    },
  ],
  text: "",
  crop: null,
  palette: [],
  wish: null,
  wishSource: null,
  ranking: null,
  chosenId: null,
  mandates: null,
};

const uid = () => crypto.randomUUID().slice(0, 8);

function wishChips(w: Wish): string {
  const parts = [
    ...w.colours.map((c) => `${c.role}: ${c.name}`),
    ...(w.fabric !== "unsure" ? [w.fabric] : []),
    ...(w.borderType !== "unsure" ? [`${w.borderType} border`] : []),
    ...w.motifs,
    ...(w.zari === "yes" ? ["zari"] : []),
  ];
  return parts.join(", ") || "nothing recognised yet";
}

export function BuyerChatPanel({
  emit,
  loadEntries,
}: {
  emit(e: BridgeEvent): void;
  /** Fresh published + browser-saved entries (so stills saved in the console count at once). */
  loadEntries(): Promise<CatalogueEntry[]>;
}) {
  const h = useHybrid();
  const [s, set] = useModuleState<WebChatState>(WEB_CHAT_KEY, INITIAL);
  const [dragging, setDragging] = useState(false);
  const [typing, setTyping] = useState(false);
  /** The photo she is framing right now (not kept: a tab switch simply closes the framer). */
  const [framing, setFraming] = useState<{ file: File; key: string } | null>(null);
  // Keep the newest thing in view, as a chat does: a message, the framer, the
  // match list or the approve card. Without this, results land below the fold.
  // Thumbnails in the match list load after that scroll and grow the log, so the
  // log stays pinned to the bottom while they load, unless she has scrolled up.
  const logRef = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const toBottom = () => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  };
  useEffect(() => {
    pinned.current = true;
    toBottom();
  }, [s.messages.length, s.ranking, s.chosenId, s.mandates, framing, typing]);
  const say = (m: Omit<ChatMsg, "id">) => set((cur) => ({ messages: [...cur.messages, { ...m, id: uid() }] }));

  const voice = useOnDeviceSpeech({
    onText: (t) => {
      set((cur) => ({ text: cur.text ? `${cur.text} ${t}` : t }));
      emit({ mode: "on device", title: "Voice read on this device", detail: "SpeechRecognition · processLocally · no audio sent", lit: ["wish"] });
    },
  });

  /** Rank `wish` against the catalogue as it is right now, and post the result. */
  const rank = async (wish: Wish) => {
    const entries = await loadEntries();
    const ranking = rankEntries(wish, entries, { tau: h.rc.values.pudavai_colour_tau, topK: h.rc.values.pudavai_top_k });
    const best = ranking.results[0];
    const note =
      ranking.results.length === 0
        ? "Nothing to rank against yet."
        : ranking.noGoodMatch
          ? `No confident match. Closest is ${Math.round(best.score * 100)}%.`
          : `Best match ${Math.round(best.score * 100)}%.`;
    set({ ranking, chosenId: null, mandates: null });
    say({
      who: "ai",
      badge: { k: "loc", t: "ranked here" },
      text: ranking.results.length ? `${note} ${entries.length} entries checked on this device. Choose one below to approve it.` : note,
    });
    emit({
      mode: "on device",
      title: "Ranked on this device",
      detail: `CIEDE2000 · tau ${h.rc.values.pudavai_colour_tau} · ${entries.length} entries checked · 0 B sent`,
      lit: ["wish", "index", "match", "out"],
      wires: ["wish-match", "index-match", "match-out"],
    });
  };

  /** She chose a match: the Buyer tab's approve card opens below it. */
  const choose = (id: string) => {
    const entry = s.ranking?.results.find((r) => r.entry.id === id)?.entry;
    if (!entry) return;
    set({ chosenId: id, mandates: null });
    emit({
      mode: "on device",
      title: "Chosen on this device",
      detail: `${entry.id} · ${entry.sellerName} · ₹${entry.priceInr.toLocaleString("en-IN")} · clip opens at ${entry.bestSec}s · 0 B sent`,
      lit: ["match", "out"],
    });
  };

  /** The Buyer tab's ApproveSheet signed the test-mode mandates in this browser. */
  const onSigned = (m: Mandates) => {
    set({ mandates: m });
    const ok = m.verified.intent && m.verified.cart;
    emit({
      mode: ok ? "on device" : "refused",
      title: ok ? "Approved in this browser · test mode" : "A mandate did not verify",
      detail: `intent ${m.verified.intent ? "verified" : "failed"} · cart ${m.verified.cart ? "verified" : "failed"} · payment sent: false · ${m.signedMs} ms · 0 B sent`,
      lit: ["wish", "out"],
    });
  };

  /** A photo arrived (dropped, attached or the sample): pin it here, then let her frame the saree. */
  const onPhoto = (file: File) => {
    // The data class pins any photo here before anything else is decided.
    emit({
      mode: "refused",
      title: "Photo classified as personal",
      detail: `${file.name} · ${formatBytes(file.size)} · private_image is pinned to this device · 0 B sent`,
      lit: ["photo"],
      wires: ["photo-gate"],
      gate: true,
    });
    setFraming({ file, key: uid() });
  };

  /** She framed the saree (PhotoFramer, as in the Buyer tab): measure exactly that part. */
  const onCropped = (crop: CroppedImage) => {
    setFraming(null);
    // The previous photo's URL is not revoked: it is still shown earlier in the thread.
    const palette = measurePalette(crop.pixels);
    set({ crop, palette, wish: null });
    say({ who: "me", photo: { url: crop.url, caption: `framed ${crop.width}×${crop.height}px · ${formatBytes(crop.bytes)} · stays here` } });
    const top = palette[0];
    const near = top ? nearestColourName(top.lab) : null;
    say({
      who: "ai",
      badge: { k: "blk", t: "kept on this device" },
      text:
        `That is a personal photo, so it stays in this browser. Code measured ${palette.length} colour${palette.length === 1 ? "" : "s"} from the part you framed` +
        (top && near ? `; the dominant one covers ${Math.round(top.share * 100)}% and sits nearest to ${near.name} (ΔE ${near.deltaE.toFixed(1)}).` : ".") +
        " Tell me what you remember, or press “Read it with Nano” to have Gemini Nano read the framed photo here.",
    });
    emit({
      mode: "on device",
      title: "Measured on this device",
      detail: `${palette.length} colours in CIELAB by code, from the part she framed · no model ran · 0 B sent`,
      lit: ["photo"],
    });
  };

  const send = async (raw?: string) => {
    const text = (raw ?? s.text).trim();
    if (!text) return;
    set({ text: "" });
    say({ who: "me", text });
    // Instant path: her words (and the measured photo colours, if any) mapped to
    // the fixed lists by code. No model runs, so the badge says so.
    const wish = manualWish(s.palette, text);
    set({ wish, wishSource: "code" });
    say({ who: "ai", badge: { k: "loc", t: "mapped by code on this device" }, text: `Read as fixed choices: ${wishChips(wish)}.` });
    emit({
      mode: "on device",
      title: "Mapped by code on this device",
      detail: "Her words → fixed list values · no model ran · 0 B sent",
      lit: ["wish"],
    });
    await rank(wish);
  };

  /** The real call A. */
  const readWithNano = async () => {
    if (!s.crop) return;
    emit({ mode: "on device", title: "Reading with Gemini Nano…", detail: "private_image · ONLY_ON_DEVICE", lit: ["photo", "nano"], wires: ["photo-nano"] });
    setTyping(true);
    const box: { err?: RunError } = {};
    let res: Awaited<ReturnType<typeof h.ask>> = null;
    try {
      res = await h.ask({
        moduleId: SEARCH_MODULE_ID,
        purpose: NANO_PURPOSE,
        userText: s.text,
        taskType: "quick",
        dataClass: "private_image",
        schemaId: "wish",
        call: "wish",
        parts: wishParts(s.crop, s.text),
        validate: (t) => parseWishText(t).ok,
        onError: (e) => (box.err = e),
      });
    } finally {
      setTyping(false);
    }
    if (!res) {
      const msg = box.err?.message ?? "Gemini Nano did not run.";
      say({ who: "ai", badge: { k: "blk", t: "nothing sent" }, text: `${msg} The code-mapped wish stands; nothing left this browser.` });
      emit({ mode: "refused", title: "Gemini Nano did not run", detail: msg, lit: ["photo", "nano"] });
      return;
    }
    const where = res.source === "on_device" ? { k: "loc" as const, t: "Gemini Nano · on device" } : { k: "cld" as const, t: `${res.model} · in cloud` };
    const core = interpretWishReply(res.text).core;
    if (!core) {
      say({ who: "ai", badge: where, text: "Gemini Nano answered, but not in the fixed lists. Keeping the code-mapped wish." });
      return;
    }
    const wish = finaliseWish(core, s.palette, "on_device_model");
    set({ wish, wishSource: res.source });
    say({
      who: "ai",
      badge: where,
      text:
        `${res.valid ? "Read by Gemini Nano" : "Gemini Nano answered in plain text; code mapped it to the lists"}: ${wishChips(wish)}. ` +
        `inferenceSource = ${res.source}, ${formatBytes(res.bytesOut ?? 0)} sent, ${(res.latencyMs / 1000).toFixed(1)} s.`,
    });
    emit({
      mode: res.source === "on_device" ? "on device" : "cloud",
      title: res.source === "on_device" ? "Read by Gemini Nano, on this device" : "Answered in the cloud",
      detail: `inferenceSource: ${res.source} · ${formatBytes(res.bytesOut ?? 0)} sent · ${(res.latencyMs / 1000).toFixed(1)} s`,
      lit: ["photo", "nano", "wish"],
      wires: ["photo-nano", "nano-wish"],
    });
    await rank(wish);
  };

  const loadSample = async () => {
    try {
      onPhoto(await fileFromUrl(BUYER_SAMPLE_PHOTO, "sample-saree.jpg"));
    } catch (e) {
      say({ who: "ai", badge: { k: "blk", t: "not read" }, text: e instanceof Error ? e.message : "The sample photo could not be loaded." });
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const files = [...(e.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"));
    if (!files.length) {
      emit({ mode: "refused", title: "Dropped item was not an image", detail: "only image files are read here" });
      return;
    }
    onPhoto(files[0]);
  };

  const busy = !!h.running || typing;
  const chosen = s.ranking?.results.find((r) => r.entry.id === s.chosenId)?.entry ?? null;

  return (
    <div className="st-col">
      <div className="st-own">
        <span className="av" aria-hidden>
          S
        </span>
        <span className="who">
          <b>The shopper</b>
          <i>Chennai · her own browser</i>
        </span>
        <span className="sig">signed in</span>
      </div>

      <div
        className={cn("wpanel", dragging && "drag")}
        data-testid="web-chat"
        onDragEnter={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={onDrop}
      >
        <div className="wphead">
          <b>
            {appConfig.appName.split(" ")[0]} <i>{appConfig.appName.split(" ").slice(1).join(" ")}</i>
          </b>
          <span className="chip loc">on device</span>
        </div>

        <div
          className="wlog"
          aria-live="polite"
          ref={logRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            pinned.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 40;
          }}
          onLoadCapture={() => {
            if (pinned.current) toBottom();
          }}
        >
          {s.messages.map((m) => (
            <div key={m.id} className={cn("msg", m.who)}>
              {m.badge && (
                <span className={cn("meta", m.badge.k)}>
                  <u />
                  {m.badge.t}
                </span>
              )}
              <div className="bub">
                {m.text}
                {m.photo && (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.photo.url} alt="The photo you dropped" className="block w-[150px] rounded-[9px]" />
                    <small className="mt-1 block font-mono text-[9.5px] opacity-75">{m.photo.caption}</small>
                  </>
                )}
              </div>
            </div>
          ))}
          {framing && (
            <div className="msg ai wide" data-testid="web-framer">
              <span className="meta loc">
                <u />
                frame the saree · on this device
              </span>
              <div className="bub">Drag a box over the saree, then press “Use this frame”. Only the framed part is measured and read.</div>
              {/* Outside the bubble: the bubble's CSS caps images at 150px, too small to frame on. */}
              <div className="rounded-[12px] border border-border bg-surface p-2.5 text-foreground">
                <PhotoFramer key={framing.key} initialFile={framing.file} onCropped={onCropped} />
                <button type="button" className="mt-2 text-[10.5px] font-semibold underline underline-offset-2" onClick={() => setFraming(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
          {s.ranking && s.ranking.results.length > 0 && (
            <div className="msg ai wide" data-testid="web-results">
              <span className="meta loc">
                <u />
                ranked here · choose one
              </span>
              <div className="overflow-hidden rounded-[12px] border border-border bg-surface text-foreground">
                <MatchList ranking={s.ranking} onChoose={choose} />
              </div>
            </div>
          )}
          {chosen && s.wish && (
            <div className="msg ai wide" data-testid="web-approve">
              <span className="meta loc">
                <u />
                approve · test mode, signed here
              </span>
              <ApproveSheet entry={chosen} wish={s.wish} mandates={s.mandates} onSigned={onSigned} />
            </div>
          )}
          {typing && (
            <div className="msg ai">
              <span className="meta loc">
                <u />
                Gemini Nano · on device
              </span>
              <div className="bub">
                <span className="typing">
                  <span />
                  <span />
                  <span />
                </span>{" "}
                Reading your photo here. Gemini Nano is slow on this laptop; about a minute is normal.
              </div>
            </div>
          )}
        </div>

        <form
          className="wcomp"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <button
            className="iconb"
            type="button"
            aria-pressed={voice.status === "listening"}
            aria-label="Voice input, on this device only"
            title={voice.reason}
            disabled={!voice.usable || busy}
            onClick={() => void voice.toggle()}
          >
            ●
          </button>
          <label className="iconb" title="Attach a photo — read here, never uploaded">
            +
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) onPhoto(f);
              }}
            />
          </label>
          <input
            type="text"
            value={s.text}
            onChange={(e) => set({ text: e.target.value })}
            placeholder="Describe the saree you remember"
            aria-label="Message"
          />
          <button className="sendb" type="submit" disabled={busy || !s.text.trim()}>
            Send
          </button>
        </form>

        <div className="chips">
          {s.crop && (
            <button type="button" onClick={() => void readWithNano()} disabled={busy} title="The real call A: private_image, pinned to ONLY_ON_DEVICE">
              Read it with Nano
            </button>
          )}
          {SAY.map((c) => (
            <button key={c.label} type="button" disabled={busy} onClick={() => void send(c.text)}>
              {c.label}
            </button>
          ))}
          <button type="button" disabled={busy} onClick={() => void loadSample()}>
            use a sample photo
          </button>
        </div>
        <p className="hint">
          {voice.status === "listening" ? voice.reason : "Drag a photo anywhere onto this panel — it is read here and never uploaded"}
        </p>
      </div>
    </div>
  );
}
