"use client";

import { useState } from "react";
import { Download, Loader2, Trash2 } from "lucide-react";
import type { CatalogueEntry } from "@/lib/hybrid/types";
import { buildPublishIndex, removeSessionEntry } from "@/lib/pudavai/catalogue-store";
import { Badge, Card, CardBody, CardHeader, CardTitle } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";

/**
 * Publish = download the merged index.json. On a static host nothing can be
 * written from the browser, so the operator copies the file and clips into
 * public/catalogue/ and redeploys (shown below).
 */
export function PublishBar({
  published,
  session,
  onSessionChange,
}: {
  published: CatalogueEntry[];
  session: CatalogueEntry[];
  onSessionChange: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [clips, setClips] = useState<string[] | null>(null);

  const download = async () => {
    setBusy(true);
    setErr(null);
    try {
      const { doc, clipsToCopy } = await buildPublishIndex(published, session);
      const url = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2) + "\n"], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "index.json";
      a.click();
      URL.revokeObjectURL(url);
      setClips(clipsToCopy);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not build the index.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Catalogue</CardTitle>
        <div className="flex gap-1.5">
          <Badge tone="idle">{published.length} published</Badge>
          <Badge tone="primary">{session.length} in this browser</Badge>
        </div>
      </CardHeader>
      <CardBody className="space-y-3 text-[13px]">
        {session.length === 0 ? (
          <p className="text-muted-foreground">No sarees indexed in this browser yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-[9px] border border-border">
            {session.map((e) => (
              <li key={e.id} className="flex items-center gap-2 px-3 py-1.5">
                <span className="font-mono text-[12px]">{e.id}</span>
                <span className="text-muted-foreground">
                  ₹{e.priceInr.toLocaleString("en-IN")} · {e.fabric} · best {e.bestSec}s
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="ml-auto"
                  aria-label={`Remove ${e.id}`}
                  onClick={async () => {
                    await removeSessionEntry(e.id);
                    onSessionChange();
                  }}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-muted-foreground">
          Search in this browser already uses these entries. To publish them for everyone, download the index and redeploy.
        </p>
        <Button variant="outline" onClick={download} disabled={busy || session.length === 0}>
          {busy ? <Loader2 className="animate-spin" /> : <Download />} Download index.json
        </Button>
        {clips && (
          <div className="rounded-[9px] bg-muted px-3 py-2 text-[12.5px]">
            <p className="font-medium">To publish:</p>
            <ol className="list-decimal space-y-0.5 pl-5">
              <li>
                Replace <span className="font-mono">public/catalogue/index.json</span> with the downloaded file.
              </li>
              <li>
                Copy {clips.length ? clips.map((c) => <span key={c} className="font-mono">{c} </span>) : "the clips"} into{" "}
                <span className="font-mono">public/catalogue/clips/</span> (compressed MP4).
              </li>
              <li>
                Run <span className="font-mono">npm run export</span> and <span className="font-mono">firebase deploy --only hosting</span>.
              </li>
            </ol>
          </div>
        )}
        {err && <p className="text-danger">{err}</p>}
      </CardBody>
    </Card>
  );
}
