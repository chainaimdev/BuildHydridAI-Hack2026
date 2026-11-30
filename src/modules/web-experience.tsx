"use client";

/**
 * Web experience: the landing tab. Her chat on the left, his console on the
 * right, and between them a live picture of the router (the final UI design's
 * "stageW" view, built on the real pipeline).
 *
 * This module adds no AI path of its own. Her Nano call is the Buyer tab's call
 * A, made through ask() with that tab's module id; his console measures stills
 * locally and saves them with the Admin tab's store. The bridge reads this
 * session's call log for its meters and TRACE_STEPS for its replay.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Globe } from "lucide-react";
import type { WorkspaceModule } from "./types";
import type { CatalogueEntry } from "@/lib/hybrid/types";
import { useHybrid, useModuleState } from "@/state/hybrid-store";
import { SEARCH_MODULE_ID, formatBytes } from "@/lib/pudavai/gate";
import { listSessionEntries, loadPublishedIndex } from "@/lib/pudavai/catalogue-store";
import { TRACE_STEPS } from "@/components/howitworks/trace-steps";
import { applyLive, IDLE_BRIDGE, replayStep, type BridgeEvent, type BridgeState } from "@/components/stage/bridge-events";
import { LiveBridge } from "@/components/stage/LiveBridge";
import { BuyerChatPanel, WEB_CHAT_KEY, type WebChatState } from "@/components/stage/BuyerChatPanel";
import { DealPanel } from "@/components/stage/DealPanel";
import { SellerConsolePanel } from "@/components/stage/SellerConsolePanel";
import { StageTruth } from "@/components/stage/StageTruth";
import { CATALOGUE_MODULE_ID } from "./catalogue-index";

/** Time on each step while the replay plays. */
const REPLAY_MS = 2400;

/** Published index + entries saved in this browser, de-duplicated by id (session wins). */
async function loadAllEntries(): Promise<CatalogueEntry[]> {
  const byId = new Map<string, CatalogueEntry>();
  try {
    for (const e of (await loadPublishedIndex()).entries) byId.set(e.id, e);
  } catch {
    // Offline or missing index: what is in this browser still ranks.
  }
  try {
    for (const e of await listSessionEntries()) byId.set(e.id, e);
  } catch {
    // IndexedDB blocked (private mode): the published index still ranks.
  }
  return [...byId.values()];
}

function WebExperiencePanel() {
  const h = useHybrid();
  const [bridge, setBridge] = useModuleState<BridgeState>("web-experience:bridge", IDLE_BRIDGE);
  const [playing, setPlaying] = useState(false);
  const [entries, setEntries] = useState<CatalogueEntry[]>([]);

  const loadEntries = useCallback(async () => {
    const list = await loadAllEntries();
    setEntries(list);
    return list;
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadAllEntries().then((list) => {
      if (!cancelled) setEntries(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const emit = useCallback(
    (e: BridgeEvent) => {
      setPlaying(false);
      setBridge((prev) => applyLive(prev, e));
    },
    [setBridge],
  );

  // Replay: one step every REPLAY_MS, stopping at the last.
  useEffect(() => {
    if (!playing) return;
    const next = (bridge.step ?? -1) + 1;
    if (next >= TRACE_STEPS.length) {
      const t = setTimeout(() => setPlaying(false), 0);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setBridge((prev) => replayStep(prev, next)), bridge.step === null ? 0 : REPLAY_MS);
    return () => clearTimeout(t);
  }, [playing, bridge.step, setBridge]);

  // The meters: bytes each real AI call reported this session.
  const leftPhone = useMemo(
    () => h.callLog.filter((c) => c.moduleId === SEARCH_MODULE_ID).reduce((n, c) => n + (c.bytesOut ?? 0), 0),
    [h.callLog],
  );
  const leftShop = useMemo(() => h.callLog.filter((c) => c.call === "index").reduce((n, c) => n + (c.bytesOut ?? 0), 0), [h.callLog]);

  const chat = h.moduleState[WEB_CHAT_KEY] as WebChatState | undefined;
  const labels = {
    photo: chat?.crop ? `${formatBytes(chat.crop.bytes)} · pinned` : "pinned here",
    match: `CIEDE2000 · tau ${h.rc.values.pudavai_colour_tau}`,
    clip: "public video",
    cloud: h.rc.values.ai_cloud_model.replace(/^gemini-/, ""),
    index: `${entries.length} entr${entries.length === 1 ? "y" : "ies"}`,
  };

  const n = TRACE_STEPS.length;
  const live = bridge.mode === "on device" ? "live" : bridge.mode === "refused" ? "live blk" : "";
  const liveR = bridge.mode === "cloud" ? "live" : "";

  return (
    <div className="stg" id="stageW">
      <div className="st-wrap">
        <div className="st-grid">
          <BuyerChatPanel emit={emit} loadEntries={loadEntries} />

          <div className={`st-link l ${live}`} aria-hidden>
            <i />
            <em />
          </div>

          <div className="st-col mid">
            <div className="st-own none">
              <span className="who">
                <b>No account here</b>
                <i>unowned · transit only</i>
              </span>
            </div>
            <LiveBridge
              state={bridge}
              labels={labels}
              leftPhone={leftPhone}
              leftShop={leftShop}
              playing={playing}
              onPlay={() => {
                if (playing) return setPlaying(false);
                if (bridge.step !== null && bridge.step >= n - 1) setBridge((prev) => ({ ...prev, step: null }));
                setPlaying(true);
              }}
              onPrev={() => {
                setPlaying(false);
                setBridge((prev) => replayStep(prev, (prev.step ?? 0) - 1));
              }}
              onNext={() => {
                setPlaying(false);
                setBridge((prev) => replayStep(prev, prev.step === null ? 0 : prev.step + 1));
              }}
            />
            <DealPanel chat={chat} entries={entries} leftPhone={leftPhone} leftShop={leftShop} />
          </div>

          <div className={`st-link r ${liveR}`} aria-hidden>
            <i />
            <em />
          </div>

          <SellerConsolePanel
            emit={emit}
            entries={entries}
            onSaved={async () => {
              await loadEntries();
              // The Buyer tab caches the catalogue; drop that cache so it sees the new entries.
              h.setModuleState("catalogue-cache", () => ({ entries: [], problems: [], loadedAt: 0 }));
            }}
            onOpenAdmin={() => h.setModuleId(CATALOGUE_MODULE_ID)}
          />
        </div>
      </div>

      <StageTruth
        items={[
          {
            title: "Your drops are read here",
            body: "Photos and stills are decoded and measured in this browser with the same code as the Buyer tab. A photo is private_image: the router pins it to this device before consent is even asked.",
          },
          {
            title: "Code first, Nano when you ask",
            body: "Her words become fixed choices by code at once, and say so. “Read it with Nano” makes the real on-device call; its badge is the SDK's inferenceSource.",
          },
          {
            title: "The meters are the call log",
            body: "Both meters add up the bytes each real AI call reported this session. Chat and stills move neither: only indexing a clip in the Admin tab crosses to the cloud.",
          },
          {
            title: "Voice is on-device or off",
            body: "The mic works only when the browser confirms on-device recognition (SpeechRecognition.available with processLocally). It never falls back to a speech service.",
          },
        ]}
      />
    </div>
  );
}

export const webExperienceModule: WorkspaceModule = {
  id: "web-experience",
  label: "Web experience",
  kicker: "CHAT + CONSOLE",
  icon: Globe,
  eyebrow: "The experience · web",
  headline: "She types. He uploads.\nOnly one of them crosses.",
  description:
    "The same router, without the phones. Her side is a chat window; his is a catalogue console. Every reply is stamped with what produced it, and the diagram in the middle follows what you actually do — drop a real photo and watch it stop at the line.",
  layout: "stage",
  systemInstruction: "",
  Panel: WebExperiencePanel,
};
