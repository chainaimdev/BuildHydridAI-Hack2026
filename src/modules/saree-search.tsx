"use client";

/**
 * Find a saree — Meena's five steps (Design V3.1 §9).
 *   1 photo and frame · 2 memory words · 3 wish chips with stamp ·
 *   4 matches with video at best second · 5 approve, test-mode mandate
 *
 * Call A goes through ask() with dataClass "private_image": the router pins it to
 * ONLY_ON_DEVICE whatever the toggle or consent, and the gate refuses it on any
 * cloud-capable mode. With no local model the router blocks it and this tab
 * switches to manual chips — no AI call, nothing sent.
 */
import { useMemo, useState } from "react";
import { ArrowLeft, Loader2, RotateCcw, Search, Sparkles } from "lucide-react";
import type { WorkspaceModule } from "./types";
import type { CatalogueEntry, PaletteColour, RunResult, Wish } from "@/lib/hybrid/types";
import { useHybrid, useModuleState, type RunError } from "@/state/hybrid-store";
import { SEARCH_MODULE_ID } from "@/lib/pudavai/gate";
import { finaliseWish, interpretWishReply, manualWish, wishParts } from "@/lib/pudavai/compile-wish";
import { parseWishText } from "@/lib/pudavai/wish-schema";
import { rankEntries } from "@/lib/pudavai/matcher";
import { listSessionEntries, loadPublishedIndex } from "@/lib/pudavai/catalogue-store";
import { measurePalette } from "@/lib/vision/colour";
import { shrinkJpeg, type CroppedImage } from "@/lib/vision/crop";
import { Card, CardBody } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { RunNotice } from "@/components/common/RunStatus";
import { ModelStatus } from "@/components/common/ModelStatus";
import { WhatLeavesPanel } from "@/components/common/WhatLeavesPanel";
import { PhotoFramer } from "@/components/search/PhotoFramer";
import { MemoryInput } from "@/components/search/MemoryInput";
import { WishCard } from "@/components/search/WishCard";
import { MatchList } from "@/components/search/MatchList";
import { ApproveSheet, type Mandates } from "@/components/search/ApproveSheet";
import { cn } from "@/lib/utils";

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
}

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
};

interface CatalogueCache {
  entries: CatalogueEntry[];
  problems: string[];
  loadedAt: number;
}

const STEPS: { n: Step; label: string }[] = [
  { n: 1, label: "Photo" },
  { n: 2, label: "Memory" },
  { n: 3, label: "Wish" },
  { n: 4, label: "Matches" },
  { n: 5, label: "Approve" },
];

const MANUAL_CODES = new Set(["nano_unavailable", "nano_not_downloaded", "no_engine", "needs_permission"]);

function SareeSearchPanel() {
  const h = useHybrid();
  const [s, set, reset] = useModuleState<SearchState>(SEARCH_MODULE_ID, INITIAL);
  const [cache, setCache] = useModuleState<CatalogueCache>("catalogue-cache", { entries: [], problems: [], loadedAt: 0 });
  const [working, setWorking] = useState(false);
  const [loadingCatalogue, setLoadingCatalogue] = useState(false);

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
    set({ crop, photoName: name, palette: measurePalette(crop.pixels), step: 2, wish: null, wishResult: null, wishNote: null, chosenId: null, mandates: null });
  };

  const goManual = (note: string) => {
    h.clearError();
    set({ wish: manualWish(s.palette, s.words), wishResult: null, wishNote: note, step: 3 });
  };

  /** Call A, with the retries Design V3 §5a describes. */
  const makeWish = async () => {
    if (!s.crop) return;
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
            set({ wish: finaliseWish(core, s.palette, "on_device_model"), wishResult: res, wishNote: null, step: 3 });
            return;
          }
          if (!retriedInvalid) {
            retriedInvalid = true;
            continue;
          }
          const mapped = interpretWishReply(res.text);
          if (mapped.core) {
            set({
              wish: finaliseWish(mapped.core, s.palette, "on_device_model"),
              wishResult: res,
              wishNote: "Gemini Nano answered in plain text; its words were mapped to the lists by code. Please check each chip.",
              step: 3,
            });
            return;
          }
          goManual("Gemini Nano's answer did not fit the lists twice. Pick the chips yourself; colours are measured from your photo.");
          return;
        }
        const err = box.err;
        if (err && !shrunk && err.code === "sdk_error" && /too large|too many|token|quota|exceed/i.test(err.message)) {
          crop = await shrinkJpeg(crop);
          shrunk = true;
          continue;
        }
        if (err && MANUAL_CODES.has(err.code)) {
          goManual(`${err.message} Manual mode: pick the chips yourself — nothing was sent. Colours are measured from your photo by code.`);
          return;
        }
        if (err) goManual(`On-device model failed: ${err.message} Pick the chips yourself; nothing was sent.`);
        return;
      }
    } finally {
      setWorking(false);
    }
  };

  const startOver = () => {
    if (s.crop) URL.revokeObjectURL(s.crop.url);
    reset();
    h.clearError();
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-4">
        <ModelStatus />

        <ol className="flex flex-wrap items-center gap-1.5 text-[12.5px]" aria-label="Steps">
          {STEPS.map((st) => (
            <li
              key={st.n}
              aria-current={s.step === st.n ? "step" : undefined}
              className={cn(
                "rounded-full border px-2.5 py-0.5",
                s.step === st.n ? "border-primary bg-primary-soft font-semibold text-primary" : s.step > st.n ? "border-border text-foreground" : "border-border text-idle",
              )}
            >
              {st.n} {st.label}
            </li>
          ))}
          {s.step > 1 && (
            <Button size="sm" variant="ghost" className="ml-auto" onClick={startOver}>
              <RotateCcw /> Start over
            </Button>
          )}
        </ol>

        {s.step === 1 && <PhotoFramer onCropped={onCropped} />}

        {s.step === 2 && s.crop && (
          <Card>
            <CardBody className="space-y-4">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.crop.url} alt="Framed part of your photo" className="h-24 rounded-md border border-border" />
                <div className="text-[12.5px] text-muted-foreground">
                  <p>
                    Framed area · <span className="font-mono">{s.crop.width}×{s.crop.height}px</span>
                  </p>
                  <Button size="sm" variant="ghost" onClick={() => set({ step: 1 })}>
                    <ArrowLeft /> Change photo
                  </Button>
                </div>
              </div>
              <MemoryInput value={s.words} onChange={(v) => set({ words: v })} />
              <Button onClick={makeWish} disabled={working || !!h.running} data-testid="make-wish">
                {working ? <Loader2 className="animate-spin" /> : <Sparkles />} Make my wish
              </Button>
            </CardBody>
          </Card>
        )}

        {s.step >= 2 && <RunNotice purpose={PURPOSE} />}

        {s.step >= 3 && s.wish && (
          <>
            <WishCard wish={s.wish} onChange={(w) => set({ wish: w, mandates: null })} result={s.wishResult} note={s.wishNote} />
            {s.step === 3 && (
              <Button
                onClick={async () => {
                  set({ step: 4 });
                  await loadCatalogue();
                }}
                data-testid="find-matches"
              >
                <Search /> Find matches
              </Button>
            )}
          </>
        )}

        {s.step >= 4 && (
          <div className="space-y-2">
            {loadingCatalogue && (
              <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Loading the catalogue…
              </p>
            )}
            {cache.problems.length > 0 && (
              <ul className="rounded-md border border-[#f1cdc6] bg-danger-soft px-3 py-2 text-[12.5px] text-danger">
                {cache.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
            {cache.loadedAt > 0 && (
              <div className="flex items-center justify-between text-[12px] text-muted-foreground">
                <span>
                  {cache.entries.length} saree{cache.entries.length === 1 ? "" : "s"} in the catalogue · ranked on this device by code
                </span>
                <Button size="sm" variant="ghost" onClick={() => loadCatalogue(true)} disabled={loadingCatalogue}>
                  <RotateCcw /> Reload catalogue
                </Button>
              </div>
            )}
            {ranking && s.step === 4 && cache.loadedAt > 0 && <MatchList ranking={ranking} onChoose={(id) => set({ chosenId: id, step: 5, mandates: null })} />}
          </div>
        )}

        {s.step === 5 && chosen && s.wish && (
          <div className="space-y-2">
            <Button size="sm" variant="ghost" onClick={() => set({ step: 4 })}>
              <ArrowLeft /> Back to matches
            </Button>
            <ApproveSheet entry={chosen} wish={s.wish} mandates={s.mandates} onSigned={(m) => set({ mandates: m })} />
          </div>
        )}
      </div>

      <aside className="space-y-4">
        <WhatLeavesPanel
          photoBytes={s.crop?.bytes ?? null}
          photoSize={s.crop ? `${s.crop.width}×${s.crop.height}px JPEG` : null}
          wordsChars={s.words.length}
          mandateSigned={!!s.mandates}
        />
      </aside>
    </div>
  );
}

export const sareeSearchModule: WorkspaceModule = {
  id: SEARCH_MODULE_ID,
  label: "Find a saree",
  icon: Search,
  description: "Photo and memory → a wish made on this device → matching sarees from seller videos.",
  systemInstruction: "",
  Panel: SareeSearchPanel,
};
