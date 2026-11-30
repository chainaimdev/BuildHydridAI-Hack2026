"use client";

/**
 * Add a catalogue — the operator indexes a seller video (Design V3.1 §9).
 *   drop video → name and price → index in cloud → check and fix labels → publish
 *
 * Call B goes through ask() with dataClass "public_video": the router resolves it
 * to ONLY_IN_CLOUD (the device model cannot read video). Offline, the router blocks
 * it with cloud_offline and the existing index keeps working.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { CloudUpload, Loader2, Plus, Save, Store, X } from "lucide-react";
import type { WorkspaceModule } from "./types";
import type { CatalogueEntry, RunResult } from "@/lib/hybrid/types";
import { useHybrid, useModuleState } from "@/state/hybrid-store";
import { indexParts, interpretIndexReply, itemsToEntries, slug } from "@/lib/pudavai/build-index";
import { parseIndexText } from "@/lib/pudavai/index-schema";
import { listSessionEntries, loadPublishedIndex, saveSessionEntries, SESSION_PREFIX } from "@/lib/pudavai/catalogue-store";
import { blobToBase64 } from "@/lib/vision/crop";
import { centrePixels, grabFrame, loadVideo } from "@/lib/vision/frames";
import { measurePalette } from "@/lib/vision/colour";
import { formatBytes } from "@/lib/pudavai/gate";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { RunNotice } from "@/components/common/RunStatus";
import { Stamp } from "@/components/common/Stamp";
import { VideoDrop, type DroppedVideo } from "@/components/catalogue/VideoDrop";
import { IndexPreview } from "@/components/catalogue/IndexPreview";
import { PublishBar } from "@/components/catalogue/PublishBar";
import { SellerKpis } from "@/components/catalogue/SellerKpis";
import { CatalogueTable } from "@/components/catalogue/CatalogueTable";
import { appConfig } from "@/lib/config";
import { cn } from "@/lib/utils";

export const CATALOGUE_MODULE_ID = "catalogue-index";
const PURPOSE = "Index seller video (cloud)";

/** The two menu entries that have something behind them. The design's
 *  "Buyer requests" and "Messages" are left out: nothing backs them. */
type AdminSection = "overview" | "catalogue";
const SECTION_ID: Record<AdminSection, string> = { overview: "admin-overview", catalogue: "admin-catalogue" };

function jumpTo(section: AdminSection) {
  const el = document.getElementById(SECTION_ID[section]);
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

interface CatalogueState {
  video: DroppedVideo | null;
  sellerName: string;
  priceInr: string;
  clipId: string | null;
  draft: CatalogueEntry[];
  frames: Record<string, string>;
  problems: string[];
  result: RunResult | null;
  savedMessage: string | null;
}

const INITIAL: CatalogueState = {
  video: null,
  sellerName: "",
  priceInr: "",
  clipId: null,
  draft: [],
  frames: {},
  problems: [],
  result: null,
  savedMessage: null,
};

function CatalogueIndexPanel() {
  const h = useHybrid();
  const [s, set] = useModuleState<CatalogueState>(CATALOGUE_MODULE_ID, INITIAL);
  // Same key and shape as the Find tab's catalogue cache; setting loadedAt 0 makes it reload.
  const [, setSearchCache] = useModuleState<{ entries: CatalogueEntry[]; problems: string[]; loadedAt: number }>("catalogue-cache", {
    entries: [],
    problems: [],
    loadedAt: 0,
  });
  // Whether the indexing flow is showing. Its own key, so saving (which resets
  // the draft state to INITIAL) does not fold the panel away mid-session.
  const [ui, setUi] = useModuleState<{ indexerOpen: boolean; section: AdminSection }>("catalogue-ui", {
    indexerOpen: false,
    section: "overview",
  });
  const [session, setSession] = useState<CatalogueEntry[]>([]);
  const [published, setPublished] = useState<CatalogueEntry[]>([]);
  const [stage, setStage] = useState<"idle" | "reading" | "measuring" | "saving">("idle");
  const [err, setErr] = useState<string | null>(null);

  const loadLists = () =>
    Promise.all([listSessionEntries().catch(() => []), loadPublishedIndex().then((p) => p.entries).catch(() => [])]);

  /** After a save or removal: reload both lists and make the Find tab reload its catalogue. */
  const refresh = useCallback(async () => {
    const [sess, pub] = await loadLists();
    setSession(sess);
    setPublished(pub);
    setSearchCache({ loadedAt: 0 });
  }, [setSearchCache]);

  useEffect(() => {
    let cancelled = false;
    loadLists().then(([sess, pub]) => {
      if (cancelled) return;
      setSession(sess);
      setPublished(pub);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Same de-duplication the Find tab does: a session entry wins over a
  // published one with the same id. Memoised for useEntryThumbnails.
  const all = useMemo(() => {
    const byId = new Map<string, CatalogueEntry>();
    for (const e of [...published, ...session]) byId.set(e.id, e);
    return [...byId.values()];
  }, [published, session]);

  const price = Number(s.priceInr);
  const canIndex = !!s.video && s.sellerName.trim().length > 0 && s.priceInr !== "" && Number.isFinite(price) && price >= 0;

  const index = async () => {
    if (!s.video || !canIndex) return;
    setErr(null);
    setStage("reading");
    let res: RunResult | null = null;
    try {
      const base64 = await blobToBase64(s.video.file);
      setStage("idle");
      const duration = s.video.durationSec;
      res = await h.ask({
        moduleId: CATALOGUE_MODULE_ID,
        purpose: PURPOSE,
        userText: "",
        taskType: "deep",
        dataClass: "public_video",
        schemaId: "index",
        call: "index",
        parts: indexParts({ base64, bytes: s.video.file.size }),
        validate: (t) => parseIndexText(t, duration).clean,
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setStage("idle");
    }
    if (!res) return;

    const { items, problems } = interpretIndexReply(res.text, s.video.durationSec);
    const clipId = crypto.randomUUID().slice(0, 8);
    const entries = itemsToEntries(items, {
      sellerName: s.sellerName.trim(),
      priceInr: Math.round(price),
      clipPath: SESSION_PREFIX + clipId,
      clipId,
    });

    // Measure each palette on the frame at bestSec (centre 60% of the picture).
    setStage("measuring");
    const frames: Record<string, string> = {};
    try {
      const el = await loadVideo(s.video.url);
      for (const e of entries) {
        const canvas = await grabFrame(el, e.bestSec, 640);
        e.palette = measurePalette(centrePixels(canvas, appConfig.pudavai.paletteCropFraction));
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8));
        if (blob) frames[e.id] = URL.createObjectURL(blob);
      }
    } catch (e) {
      problems.push(`Palette could not be measured: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setStage("idle");
    }
    Object.values(s.frames).forEach((u) => URL.revokeObjectURL(u));
    set({ draft: entries, frames, problems, result: res, clipId, savedMessage: null });
  };

  const save = async () => {
    if (!s.video || !s.clipId || s.draft.length === 0) return;
    const bad = s.draft.find((e) => !(e.startSec <= e.bestSec && e.bestSec <= e.endSec));
    if (bad) return setErr(`Fix the seconds of ${bad.id} first (startSec ≤ bestSec ≤ endSec).`);
    setErr(null);
    setStage("saving");
    try {
      await saveSessionEntries(s.draft, {
        id: s.clipId,
        fileName: `${slug(s.sellerName)}-${s.clipId}.mp4`,
        blob: s.video.file,
        savedAt: Date.now(),
      });
      Object.values(s.frames).forEach((u) => URL.revokeObjectURL(u));
      set({ ...INITIAL, sellerName: s.sellerName, priceInr: s.priceInr, savedMessage: `${s.draft.length} saree${s.draft.length === 1 ? "" : "s"} saved in this browser.` });
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setStage("idle");
    }
  };

  const indexerOpen = ui.indexerOpen || !!s.video || !!s.result;

  return (
    <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="space-y-4">
        <Card>
          <CardBody className="space-y-3 py-4">
            <div className="flex items-center gap-3">
              <span className="grid size-[38px] shrink-0 place-items-center rounded-[12px] bg-primary-soft font-display text-[19px] font-semibold text-primary">
                {(s.sellerName.trim() || appConfig.appName).slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0">
                <b className="block truncate text-[12px]">{s.sellerName.trim() || "Seller workspace"}</b>
                <span className="text-[10px] text-muted-foreground">Operator view</span>
              </span>
            </div>

            <nav aria-label="Admin sections" className="-mx-1 border-t border-border pt-2.5">
              {(
                [
                  { id: "overview", label: "Overview", tail: "›" },
                  { id: "catalogue", label: "All catalogue", tail: String(all.length) },
                ] as const
              ).map((item) => {
                const on = (ui.section ?? "overview") === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={on ? "true" : undefined}
                    onClick={() => {
                      setUi({ section: item.id });
                      jumpTo(item.id);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between rounded-[9px] px-2.5 py-2.5 text-left text-[12px] transition-colors",
                      on ? "bg-accent-soft font-bold text-primary" : "text-muted-foreground hover:bg-subtle-hover hover:text-foreground",
                    )}
                  >
                    {item.label}
                    <span className={cn("tabular-nums", on ? "text-primary" : "text-muted-foreground")}>{item.tail}</span>
                  </button>
                );
              })}
            </nav>
            <p className="text-[11.5px] leading-[1.5] text-muted-foreground">
              Clips here are public. They are the only thing in this app that crosses to the cloud.
            </p>
          </CardBody>
        </Card>
        <PublishBar published={published} session={session} onSessionChange={refresh} />
      </aside>

      <div className="min-w-0">
        <div id="admin-overview" className="scroll-mt-4">
          <SellerKpis entries={all} />
        </div>

        <Card id="admin-catalogue" className="scroll-mt-4 overflow-hidden">
          <CardHeader>
            <div>
              <CardTitle>All catalogue</CardTitle>
              <p className="mt-1 text-[11px] text-muted-foreground">Read once in the cloud. Matched on every shopper&apos;s own device.</p>
            </div>
            <Button onClick={() => setUi({ indexerOpen: !indexerOpen })} aria-expanded={indexerOpen}>
              {indexerOpen ? <X /> : <Plus />} {indexerOpen ? "Close" : "Index a clip"}
            </Button>
          </CardHeader>
          <CatalogueTable entries={all} />
          <div className="flex flex-wrap justify-between gap-2.5 border-t border-border px-5 py-3 text-[10px] text-muted-foreground">
            <span>
              {all.length} entr{all.length === 1 ? "y" : "ies"} from {new Set(all.map((e) => e.clipPath)).size} clip
              {new Set(all.map((e) => e.clipPath)).size === 1 ? "" : "s"}
            </span>
            <span>
              {published.length} published · {session.length} saved in this browser
            </span>
          </div>
        </Card>

        {indexerOpen && (
          <div className="mt-4 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>1 · Seller video</CardTitle>
              </CardHeader>
              <CardBody className="space-y-4">
                <VideoDrop
                  video={s.video}
                  onVideo={(v) => set({ video: v, draft: [], result: null, problems: [], savedMessage: null })}
                  sellerName={s.sellerName}
                  priceInr={s.priceInr}
                  onMeta={(m) => set(m)}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <Button onClick={index} disabled={!canIndex || stage !== "idle" || !!h.running} data-testid="index-video">
                    {stage === "reading" || h.running === PURPOSE ? <Loader2 className="animate-spin" /> : <CloudUpload />} Index in the cloud
                  </Button>
                  <span className="text-[12px] text-muted-foreground">
                    {s.video
                      ? `Sends this public video (${formatBytes(s.video.file.size)}) to cloud Gemini through Firebase AI Logic with App Check.`
                      : "Needs a video, a seller name and a price."}
                  </span>
                </div>
              </CardBody>
            </Card>

            <RunNotice purpose={PURPOSE} />
            {stage === "measuring" && (
              <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Measuring colours on each best frame…
              </p>
            )}
            {err && <p className="text-[13px] text-danger">{err}</p>}
            {s.savedMessage && <p className="text-[13px] text-local-ink">{s.savedMessage}</p>}

            {s.result && (
              <Card>
                <CardHeader>
                  <CardTitle>2 · Check and fix labels</CardTitle>
                  <Stamp result={s.result} />
                </CardHeader>
                <CardBody className="space-y-3">
                  {s.problems.length > 0 && (
                    <ul className="rounded-[9px] border border-cloud-border bg-cloud-soft px-3 py-2 text-[12px] text-cloud-ink">
                      {s.problems.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  )}
                  {s.draft.length === 0 ? (
                    <p className="text-[13px] text-muted-foreground">No sarees were found in this video.</p>
                  ) : (
                    <>
                      <IndexPreview entries={s.draft} frames={s.frames} onChange={(draft) => set({ draft })} />
                      <Button onClick={save} disabled={stage !== "idle"} data-testid="save-entries">
                        {stage === "saving" ? <Loader2 className="animate-spin" /> : <Save />} Save {s.draft.length} to this browser
                      </Button>
                    </>
                  )}
                </CardBody>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export const catalogueIndexModule: WorkspaceModule = {
  id: CATALOGUE_MODULE_ID,
  label: "Admin",
  kicker: "CATALOG",
  icon: Store,
  eyebrow: "Seller studio",
  pill: "Public clips only",
  headline: "Your catalogue, thoughtfully\nat work for you.",
  description:
    "Drop a clip. The cloud model reads it once into searchable entries — colours, craft, motifs and the second each saree looks best at. Every shopper's device then matches against it locally.",
  systemInstruction: "",
  Panel: CatalogueIndexPanel,
};
