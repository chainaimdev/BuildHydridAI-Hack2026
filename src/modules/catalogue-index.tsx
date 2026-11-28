"use client";

/**
 * Add a catalogue — the operator indexes a seller video (Design V3.1 §9).
 *   drop video → name and price → index in cloud → check and fix labels → publish
 *
 * Call B goes through ask() with dataClass "public_video": the router resolves it
 * to ONLY_IN_CLOUD (the device model cannot read video). Offline, the router blocks
 * it with cloud_offline and the existing index keeps working.
 */
import { useCallback, useEffect, useState } from "react";
import { CloudUpload, Loader2, Save, Store } from "lucide-react";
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

export const CATALOGUE_MODULE_ID = "catalogue-index";
const PURPOSE = "Index seller video (cloud)";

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
        e.palette = measurePalette(centrePixels(canvas));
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

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-4">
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
              <span className="text-[12.5px] text-muted-foreground">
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
        {s.savedMessage && <p className="text-[13px] text-local">{s.savedMessage}</p>}

        {s.result && (
          <Card>
            <CardHeader className="flex-wrap">
              <CardTitle>2 · Check and fix labels</CardTitle>
              <Stamp result={s.result} />
            </CardHeader>
            <CardBody className="space-y-3">
              {s.problems.length > 0 && (
                <ul className="rounded-md border border-[#ecdcb8] bg-cloud-soft px-3 py-2 text-[12.5px] text-[#6a4610]">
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
      <aside className="space-y-4">
        <PublishBar published={published} session={session} onSessionChange={refresh} />
      </aside>
    </div>
  );
}

export const catalogueIndexModule: WorkspaceModule = {
  id: CATALOGUE_MODULE_ID,
  label: "Add a catalogue",
  icon: Store,
  description: "Operator: index a seller's public video in the cloud, check the labels, publish.",
  systemInstruction: "",
  Panel: CatalogueIndexPanel,
};
