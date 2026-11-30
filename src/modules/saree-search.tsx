"use client";

/**
 * Buyer — her five steps as a conversation (Design V3.1 §9, re-skinned).
 *   1 photo and frame · 2 memory words · 3 wish chips with stamp ·
 *   4 matches with video at best second · 5 approve, test-mode mandate
 *
 * The chat is a presentation of that same state machine, not a new one. Call A
 * still goes through ask() with dataClass "private_image": the router pins it to
 * ONLY_ON_DEVICE whatever the toggle or consent, and the gate refuses it on any
 * cloud-capable mode. With no local model the router blocks it and this tab
 * falls back to manual chips — no AI call, nothing sent.
 *
 * The photo is framed INSIDE the thread rather than in a modal, so the crop she
 * approves is visibly the thing that goes to the model, and the transcript
 * records it.
 */
import { useMemo, useState } from "react";
import { Loader2, RotateCcw, Search } from "lucide-react";
import type { WorkspaceModule } from "./types";
import type { CatalogueEntry, PaletteColour, RunResult, Wish } from "@/lib/hybrid/types";
import { useHybrid, useModuleState, type RunError } from "@/state/hybrid-store";
import { SEARCH_MODULE_ID } from "@/lib/pudavai/gate";
import { formatBytes } from "@/lib/pudavai/gate";
import { finaliseWish, interpretWishReply, manualWish, wishParts } from "@/lib/pudavai/compile-wish";
import { parseWishText } from "@/lib/pudavai/wish-schema";
import { rankEntries } from "@/lib/pudavai/matcher";
import { listSessionEntries, loadPublishedIndex } from "@/lib/pudavai/catalogue-store";
import { measurePalette, nearestColourName } from "@/lib/vision/colour";
import { shrinkJpeg, type CroppedImage } from "@/lib/vision/crop";
import { Card } from "@/components/ui/primitives";
import { appConfig } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { RunNotice } from "@/components/common/RunStatus";
import { ModelStatus } from "@/components/common/ModelStatus";
import { WhatLeavesPanel } from "@/components/common/WhatLeavesPanel";
import { PhotoFramer } from "@/components/search/PhotoFramer";
import { WishCard } from "@/components/search/WishCard";
import { MatchList } from "@/components/search/MatchList";
import { ApproveSheet, type Mandates } from "@/components/search/ApproveSheet";
import { StepRail } from "@/components/search/StepRail";
import { ChatTranscript, type ChatDraft, type ChatMessage } from "@/components/search/ChatTranscript";
import { Composer } from "@/components/search/Composer";

const PURPOSE = "Wish from photo (on-device)";

type Step = 1 | 2 | 3 | 4 | 5;

interface SearchState {
  step: Step;
  crop: CroppedImage | null;
  photoName: string | null;
  palette: PaletteColour[];
  words: string;
  wish: Wish | null;
  wishResult: RunResult | null;
  wishNote: string | null;
  chosenId: string | null;
  mandates: Mandates | null;
  messages: ChatMessage[];
  framerOpen: boolean;
}

const WELCOME: ChatMessage[] = [
  { id: "w1", kind: "assistant", text: "Welcome. Add a photo of the saree you have in mind, and a line about it if you like." },
  {
    id: "w2",
    kind: "assistant",
    text: "Your photo never leaves this laptop — the data class pins it here before consent is even asked. I read it with Gemini Nano, turn it into a set of fixed choices, and rank the catalogue locally.",
  },
];

const INITIAL: SearchState = {
  step: 1,
  crop: null,
  photoName: null,
  palette: [],
  words: "",
  wish: null,
  wishResult: null,
  wishNote: null,
  chosenId: null,
  mandates: null,
  messages: WELCOME,
  framerOpen: false,
};

interface CatalogueCache {
  entries: CatalogueEntry[];
  problems: string[];
  loadedAt: number;
}

const MANUAL_CODES = new Set(["nano_unavailable", "nano_not_downloaded", "no_engine", "needs_permission"]);

const QUICK_PROMPTS = [
  "blue silk with a gold zari border",
  "pink silk cotton for a festival",
  "gold kanchipuram silk with floral buttas",
];

const EXAMPLE = "amma's blue silk, gold zari border, peacock and stripes on the pallu";

/** One line describing the wish, built from the wish itself. */
function describeWish(w: Wish): string {
  const colours = w.colours.map((c) => `${c.role} ${c.name}`).join(", ") || "none named";
  return `colours: ${colours}; fabric: ${w.fabric}; border: ${w.borderType}; motifs: ${w.motifs.join(", ") || "none"}; zari: ${w.zari}. No free text is kept.`;
}

function SareeSearchPanel() {
  const h = useHybrid();
  const notify = useToast();
  const [s, set, reset] = useModuleState<SearchState>(SEARCH_MODULE_ID, INITIAL);
  const [cache, setCache] = useModuleState<CatalogueCache>("catalogue-cache", { entries: [], problems: [], loadedAt: 0 });
  const [working, setWorking] = useState(false);
  const [loadingCatalogue, setLoadingCatalogue] = useState(false);

  const say = (m: ChatDraft) =>
    set((cur) => ({ messages: [...cur.messages, { ...m, id: crypto.randomUUID().slice(0, 8) }] }));

  // Loads the published index + entries saved in this browser. Kept in memory, so search keeps working offline.
  const loadCatalogue = async (force = false) => {
    if ((cache.loadedAt && !force) || loadingCatalogue) return;
    setLoadingCatalogue(true);
    try {
      const problems: string[] = [];
      let published: CatalogueEntry[] = [];
      try {
        const p = await loadPublishedIndex();
        published = p.entries;
        problems.push(...p.problems);
      } catch (e) {
        problems.push(`Published index could not be loaded${h.online ? "" : " (offline)"}: ${e instanceof Error ? e.message : String(e)}`);
      }
      let session: CatalogueEntry[] = [];
      try {
        session = await listSessionEntries();
      } catch (e) {
        problems.push(`Entries saved in this browser could not be read: ${e instanceof Error ? e.message : String(e)}`);
      }
      const byId = new Map<string, CatalogueEntry>();
      for (const e of [...published, ...session]) byId.set(e.id, e);
      setCache({ entries: [...byId.values()], problems, loadedAt: Date.now() });
    } finally {
      setLoadingCatalogue(false);
    }
  };

  const ranking = useMemo(
    () => (s.wish ? rankEntries(s.wish, cache.entries, { tau: h.rc.values.pudavai_colour_tau, topK: h.rc.values.pudavai_top_k }) : null),
    [s.wish, cache.entries, h.rc.values.pudavai_colour_tau, h.rc.values.pudavai_top_k],
  );
  const chosen = cache.entries.find((e) => e.id === s.chosenId) ?? null;

  const onCropped = (crop: CroppedImage, name: string) => {
    if (s.crop) URL.revokeObjectURL(s.crop.url);
    const palette = measurePalette(crop.pixels);
    set({
      crop,
      photoName: name,
      palette,
      step: 2,
      wish: null,
      wishResult: null,
      wishNote: null,
      chosenId: null,
      mandates: null,
      framerOpen: false,
    });
    say({ kind: "photo" });
    const top = palette[0];
    if (top) {
      const near = nearestColourName(top.lab);
      say({
        kind: "system",
        tone: "ok",
        text: `Held on this device. Code measured ${palette.length} colour${palette.length === 1 ? "" : "s"} from the crop in CIELAB before any model ran — the dominant one is ${Math.round(top.share * 100)}% of the frame and sits nearest to ${near.name} (ΔE ${near.deltaE.toFixed(1)}).`,
      });
    }
    notify("Photo added. It will not be uploaded.");
  };

  const goManual = (note: string): Wish => {
    h.clearError();
    const wish = manualWish(s.palette, s.words);
    set({ wish, wishResult: null, wishNote: note, step: 3 });
    say({ kind: "system", tone: "warn", text: note });
    return wish;
  };

  /** Call A, with the retries Design V3 §5a describes. Returns the wish, or null if nothing could be built. */
  const makeWish = async (): Promise<Wish | null> => {
    if (!s.crop) return null;
    setWorking(true);
    try {
      let crop = s.crop;
      let shrunk = false;
      let retriedInvalid = false;
      for (;;) {
        const box: { err?: RunError } = {};
        const res = await h.ask({
          moduleId: SEARCH_MODULE_ID,
          purpose: PURPOSE,
          userText: s.words,
          taskType: "quick",
          dataClass: "private_image",
          schemaId: "wish",
          call: "wish",
          parts: wishParts(crop, s.words),
          validate: (t) => parseWishText(t).ok,
          onError: (e) => (box.err = e),
        });
        if (res) {
          if (res.valid) {
            const core = interpretWishReply(res.text).core!;
            const wish = finaliseWish(core, s.palette, "on_device_model");
            set({ wish, wishResult: res, wishNote: null, step: 3 });
            say({ kind: "assistant", text: `Read on this device by Gemini Nano into fixed choices — ${describeWish(wish)}` });
            say({
              kind: "system",
              tone: "ok",
              text: `${formatBytes(res.bytesOut ?? 0)} left this laptop to get that answer. The SDK reported inferenceSource = ${res.source}.`,
            });
            return wish;
          }
          if (!retriedInvalid) {
            retriedInvalid = true;
            continue;
          }
          const mapped = interpretWishReply(res.text);
          if (mapped.core) {
            const wish = finaliseWish(mapped.core, s.palette, "on_device_model");
            const note =
              "Gemini Nano answered in plain text; its words were mapped to the lists by code. Please check each chip.";
            set({ wish, wishResult: res, wishNote: note, step: 3 });
            say({ kind: "system", tone: "warn", text: note });
            return wish;
          }
          return goManual(
            "Gemini Nano's answer did not fit the lists twice. Pick the chips yourself; colours are measured from your photo.",
          );
        }
        const err = box.err;
        if (err && !shrunk && err.code === "sdk_error" && /too large|too many|token|quota|exceed/i.test(err.message)) {
          crop = await shrinkJpeg(crop);
          shrunk = true;
          continue;
        }
        if (err && MANUAL_CODES.has(err.code)) {
          return goManual(
            `${err.message} Manual mode: pick the chips yourself — nothing was sent. Colours are measured from your photo by code.`,
          );
        }
        if (err) return goManual(`On-device model failed: ${err.message} Pick the chips yourself; nothing was sent.`);
        return null;
      }
    } finally {
      setWorking(false);
    }
  };

  /** One action: her words (and photo) become a wish, then the catalogue is ranked. */
  const send = async () => {
    const words = s.words.trim();
    if (!words && !s.crop) return;
    if (words) say({ kind: "user", text: words });

    let wish = s.wish;
    if (!wish) {
      if (s.crop) {
        wish = await makeWish();
      } else {
        // No photo: no AI call at all. Her words are mapped to the fixed lists
        // by code on this device, exactly as manual mode does.
        wish = manualWish([], words);
        const note = "No photo yet, so the colours came from your words only — mapped to the fixed lists by code here. No AI call was made.";
        set({ wish, wishResult: null, wishNote: note, step: 3 });
        say({ kind: "assistant", text: `Read on this device by keyword mapping into fixed choices — ${describeWish(wish)}` });
        say({ kind: "system", tone: "warn", text: note });
      }
    }
    if (!wish) return;

    await loadCatalogue();
    set({ step: 4 });
  };

  const startOver = () => {
    if (s.crop) URL.revokeObjectURL(s.crop.url);
    reset();
    h.clearError();
  };

  const sendLabel = working ? "Reading on this device…" : s.wish ? "Search again" : "Find matches";

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.04fr)_minmax(340px,0.96fr)]">
      <div className="min-w-0 space-y-4">
        <ModelStatus />
        <StepRail step={s.step} />

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-2.5 border-b border-border px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span className="grid size-[34px] place-items-center rounded-[11px] bg-accent/20 text-[17px] text-accent">✳</span>
              <span>
                <b className="block text-[12px]">{appConfig.appName} guide</b>
                <small className="block text-[10px] text-muted-foreground">Runs on this device</small>
              </span>
            </div>
            <span className="rounded-full bg-local-soft px-2.5 py-1 text-[10px] font-bold text-local-ink">On-device reads English</span>
          </div>

          <ChatTranscript
            messages={s.messages}
            renderPhoto={() =>
              s.crop ? (
                <span className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.crop.url} alt="The part of your photo you framed" className="mb-2 block w-[150px] rounded-[9px]" />
                  <span className="block font-mono text-[10px] text-muted-foreground">
                    framed {s.crop.width}×{s.crop.height}px · {formatBytes(s.crop.bytes)} · stays here
                  </span>
                </span>
              ) : null
            }
          >
            {s.framerOpen && (
              <div className="mb-3 rounded-[14px] border border-dashed border-border bg-background p-3.5">
                <PhotoFramer onCropped={onCropped} />
                <Button variant="ghost" size="sm" className="mt-2" onClick={() => set({ framerOpen: false })}>
                  Cancel
                </Button>
              </div>
            )}

            {s.messages.length <= WELCOME.length && !s.framerOpen && (
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => set({ words: q })}
                    className="rounded-full border border-border bg-surface px-3 py-1.5 text-[10.5px] text-primary transition-colors hover:bg-muted"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
          </ChatTranscript>

          <Composer
            value={s.words}
            onChange={(v) => set({ words: v })}
            onSend={send}
            onAddPhoto={() => set({ framerOpen: !s.framerOpen })}
            onHelp={() => set({ words: EXAMPLE })}
            hasPhoto={!!s.crop}
            busy={working || !!h.running}
            sendLabel={sendLabel}
          />
        </Card>

        <RunNotice purpose={PURPOSE} />

        {s.step > 1 && (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={startOver}>
              <RotateCcw /> Start over
            </Button>
            {s.wish && (
              <Button
                size="sm"
                variant="outline"
                data-testid="find-matches"
                disabled={loadingCatalogue}
                onClick={async () => {
                  await loadCatalogue(true);
                  set({ step: 4 });
                }}
              >
                {loadingCatalogue ? <Loader2 className="animate-spin" /> : <Search />} Reload catalogue and re-rank
              </Button>
            )}
          </div>
        )}

        {s.step >= 3 && s.wish && (
          <WishCard wish={s.wish} onChange={(w) => set({ wish: w, mandates: null })} result={s.wishResult} note={s.wishNote} />
        )}

        <WhatLeavesPanel
          photoBytes={s.crop?.bytes ?? null}
          photoSize={s.crop ? `${s.crop.width}×${s.crop.height}px JPEG` : null}
          wordsChars={s.words.length}
          mandateSigned={!!s.mandates}
        />
      </div>

      <div className="grid min-w-0 gap-4">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-5 py-4">
            <div>
              <h3 className="font-display text-[18px] font-semibold">Closest matches</h3>
              <p className="mt-0.5 text-[10px] text-muted-foreground">
                {ranking && cache.loadedAt > 0
                  ? `${cache.entries.length} entr${cache.entries.length === 1 ? "y" : "ies"} checked on this device${
                      ranking.results.length > 0 ? ` · best ${Math.round(ranking.results[0].score * 100)}%` : ""
                    }`
                  : "Add a photo or a description to search"}
              </p>
            </div>
            <span className="rounded-full border border-border bg-surface px-2.5 py-1.5 text-[10px] text-muted-foreground">
              Ranked on device
            </span>
          </div>

          {loadingCatalogue && (
            <p className="flex items-center gap-2 px-5 py-4 text-[13px] text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading the catalogue…
            </p>
          )}
          {cache.problems.length > 0 && (
            <ul className="mx-5 my-3 rounded-[9px] border border-danger-border bg-danger-soft px-3 py-2 text-[12px] text-danger">
              {cache.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          {ranking && s.step >= 4 && cache.loadedAt > 0 ? (
            <MatchList ranking={ranking} onChoose={(id) => set({ chosenId: id, step: 5, mandates: null })} />
          ) : (
            !loadingCatalogue && (
              <p className="px-5 py-8 text-center text-[12.5px] text-muted-foreground">
                Nothing ranked yet. Add the photo, say what you remember, and the matching happens here on your device.
              </p>
            )
          )}
          <p className="border-t border-border px-5 py-3.5 text-[10px] leading-[1.5] text-muted-foreground">
            Ranked by CIEDE2000 colour distance plus label agreement, tau {h.rc.values.pudavai_colour_tau}, top{" "}
            {h.rc.values.pudavai_top_k} — the weights in <span className="font-mono">src/lib/pudavai/matcher.ts</span>.
            {s.crop ? " The body colour uses the Lab measured from your crop." : ""}
          </p>
        </Card>

        {s.step === 5 && chosen && s.wish && (
          <ApproveSheet entry={chosen} wish={s.wish} mandates={s.mandates} onSigned={(m) => set({ mandates: m })} />
        )}
      </div>
    </div>
  );
}

export const sareeSearchModule: WorkspaceModule = {
  id: SEARCH_MODULE_ID,
  label: "Buyer",
  kicker: "DISCOVERY",
  icon: Search,
  eyebrow: "Buyer discovery",
  pill: "Your photo stays on this device",
  headline: "Find the piece you\nhave in mind.",
  description:
    "Add a photo of the saree you remember, and a line of English if you want. The reading happens on your own laptop; the ranking is plain code over the catalogue already on it.",
  systemInstruction: "",
  Panel: SareeSearchPanel,
};
