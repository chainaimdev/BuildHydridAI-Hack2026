"use client";

/**
 * His side of the Web experience tab: a catalogue console.
 *
 * A dropped still is measured in this browser, on its centre (readImageFile, centrePalette)
 * and becomes a catalogue entry that says only what was measured: the body
 * colour and the Lab palette. Fabric, border and zari stay "unsure", the price
 * is unset, and source is "on_device_provisional" (the Admin table badges it
 * "on-device"), so nothing claims a reading that did not happen.
 *
 * "Save to catalogue" writes those entries with saveSessionEntries(), the same
 * store the Admin tab uses. Nothing here crosses to the cloud: the real cloud
 * path, call B, indexes a public VIDEO and lives in the Admin tab, which the
 * link below opens. So the bridge's "left the shop" meter only ever moves for a
 * real cloud call.
 */
import { useState, type DragEvent } from "react";
import type { CatalogueEntry, PaletteColour } from "@/lib/hybrid/types";
import { useModuleState } from "@/state/hybrid-store";
import { saveSessionEntries } from "@/lib/pudavai/catalogue-store";
import { formatBytes } from "@/lib/pudavai/gate";
import { labToHex, nearestColourName } from "@/lib/vision/colour";
import { useEntryThumbnails } from "@/lib/catalogue/thumbnails";
import { centrePalette, readImageFile, stillFromEntry } from "@/lib/stage/samples";
import { cn } from "@/lib/utils";
import type { BridgeEvent } from "./bridge-events";

interface Pending {
  entry: CatalogueEntry;
  /** Object URL of the still, for this panel only. */
  url: string;
  fileName: string;
  bytes: number;
}
interface ConsoleState {
  pending: Pending[];
  note: string;
}
const INITIAL: ConsoleState = { pending: [], note: "nothing pending" };

const SELLER_NAME = "Weaver console";

function entryFromStill(fileName: string, palette: PaletteColour[]): CatalogueEntry {
  const body = nearestColourName(palette[0].lab).name;
  return {
    id: `still-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 4)}`,
    sellerName: SELLER_NAME,
    // Marks a still, not a clip: there is no video behind this entry.
    clipPath: `still:${fileName}`,
    priceInr: 0,
    startSec: 0,
    endSec: 0,
    bestSec: 0,
    colours: [{ role: "body", name: body }],
    fabric: "unsure",
    borderType: "unsure",
    motifs: [],
    zari: "unsure",
    palette,
    source: "on_device_provisional",
  };
}

export function SellerConsolePanel({
  emit,
  entries,
  onSaved,
  onOpenAdmin,
}: {
  emit(e: BridgeEvent): void;
  /** Published + browser-saved entries, memoised by the parent. */
  entries: CatalogueEntry[];
  onSaved(): Promise<void>;
  onOpenAdmin(): void;
}) {
  const [s, set] = useModuleState<ConsoleState>("web-experience:console", INITIAL);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const thumbs = useEntryThumbnails(entries);

  const onFile = async (file: File) => {
    try {
      const crop = await readImageFile(file, 320);
      const palette = centrePalette(crop);
      if (!palette.length) throw new Error(`Nothing measurable in ${file.name}.`);
      const entry = entryFromStill(file.name, palette);
      set((cur) => ({
        pending: [{ entry, url: crop.url, fileName: file.name, bytes: file.size }, ...cur.pending],
        note: `${cur.pending.length + 1} pending`,
      }));
      emit({
        mode: "on device",
        title: "Still measured in the shop's browser",
        detail: `${file.name} · ${palette.length} colours by code · nothing sent`,
        lit: ["index"],
      });
    } catch (e) {
      emit({ mode: "refused", title: "Could not read that file", detail: e instanceof Error ? e.message : file.name });
    }
  };

  const onFiles = (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (!images.length) {
      emit({ mode: "refused", title: "Dropped item was not an image", detail: "the console reads stills; index a video in the Admin tab" });
      return;
    }
    images.forEach((f) => void onFile(f));
  };

  const save = async () => {
    if (!s.pending.length) return;
    setBusy(true);
    try {
      await saveSessionEntries(s.pending.map((p) => p.entry));
      // Saved rows are drawn from the catalogue now, so the pending previews can go.
      for (const p of s.pending) URL.revokeObjectURL(p.url);
      const n = s.pending.length;
      set({ pending: [], note: `${n} saved in this browser` });
      await onSaved();
      emit({
        mode: "on device",
        title: "Saved to the catalogue in this browser",
        detail: `${n} entr${n === 1 ? "y" : "ies"} · colour only · 0 B sent · rank against them from the chat`,
        lit: ["index"],
      });
    } catch (e) {
      emit({ mode: "refused", title: "Not saved", detail: e instanceof Error ? e.message : "The browser store refused the entries." });
    } finally {
      setBusy(false);
    }
  };

  const sample = async () => {
    const from = entries.find((e) => !e.clipPath.startsWith("still:"));
    if (!from) {
      emit({ mode: "refused", title: "No clip to cut a still from", detail: "the published catalogue is empty" });
      return;
    }
    try {
      await onFile(await stillFromEntry(from));
    } catch (e) {
      emit({ mode: "refused", title: "Could not cut a sample still", detail: e instanceof Error ? e.message : from.id });
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    onFiles([...(e.dataTransfer?.files ?? [])]);
  };

  return (
    <div className="st-col">
      <div className="st-own r">
        <span className="av" aria-hidden>
          W
        </span>
        <span className="who">
          <b>The weaver</b>
          <i>Kanchipuram · shop browser</i>
        </span>
        <span className="sig">signed in</span>
      </div>

      <div
        className={cn("wpanel", dragging && "drag")}
        data-testid="web-console"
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
            Seller <i>studio</i>
          </b>
          <span className="chip cld">catalogue</span>
        </div>

        <div className="wbody">
          <label className="wdz">
            <b>Drop stills here</b>
            <span>or click to choose · measured in this browser</span>
            <input
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                const files = [...(e.target.files ?? [])];
                e.target.value = "";
                onFiles(files);
              }}
            />
          </label>
          <div className="chips" style={{ padding: 0 }}>
            <button type="button" onClick={() => void sample()}>
              use a sample still
            </button>
          </div>

          <div className="lbl">
            Catalogue · <span data-testid="web-entry-count">{entries.length + s.pending.length}</span>
          </div>
          <div>
            {s.pending.map((p) => (
              <div key={p.entry.id} className="went fresh in">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" />
                <span>
                  <b>{p.entry.colours.map((c) => c.name).join(" · ")}</b>
                  <s>
                    colour measured here; fabric and border unknown · {formatBytes(p.bytes)} · not saved yet
                  </s>
                  <span className="dots">
                    {p.entry.palette.slice(0, 4).map((c, i) => (
                      <u key={i} style={{ background: labToHex(c.lab) }} />
                    ))}
                  </span>
                </span>
              </div>
            ))}
            {entries.map((e) => (
              <div key={e.id} className="went">
                {thumbs[e.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbs[e.id]} alt="" />
                ) : (
                  // No frame to cut (a still entry, or the clip is still decoding): the measured palette stands in.
                  <span aria-hidden className="flex flex-col overflow-hidden rounded-[7px]" style={{ width: 34, height: 40 }}>
                    {e.palette.slice(0, 4).map((c, i) => (
                      <span key={i} className="flex-1" style={{ background: labToHex(c.lab) }} />
                    ))}
                  </span>
                )}
                <span>
                  <b>{e.colours.map((c) => c.name).join(" · ")}</b>
                  <s>
                    {e.fabric} · {e.borderType} border
                    {e.priceInr > 0 ? ` · ₹${e.priceInr.toLocaleString("en-IN")}` : " · price not set"}
                  </s>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="wfoot">
          <button className="sendb" type="button" disabled={busy || !s.pending.length} onClick={() => void save()}>
            Save to catalogue
          </button>
          <span>{s.note}</span>
        </div>
        <button type="button" className="mx-3 mb-3 text-left text-[10.5px] font-semibold underline underline-offset-2" onClick={onOpenAdmin}>
          Index a clip in the cloud →
        </button>
      </div>
    </div>
  );
}
