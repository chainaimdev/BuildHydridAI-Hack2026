"use client";

/**
 * "What's on the table": the data the Web experience tab is actually working
 * with, under the bridge. Three parts, each read from real state, never typed in:
 *   - her side: the wish (fixed choices only), what made it, the photo kept here;
 *   - his side: the catalogue and where its entries came from, and the entry she
 *     chose, with the labels and source the published index or browser store holds;
 *   - the deal: the test-mode mandates the Buyer tab's ApproveSheet signed in this
 *     browser, whether each verified, and the payment mandate that is never sent.
 * The byte figures are the session call log's, the same as the bridge meters.
 */
import type { ReactNode } from "react";
import type { CatalogueEntry, Wish } from "@/lib/hybrid/types";
import { formatBytes } from "@/lib/pudavai/gate";
import type { WebChatState } from "./BuyerChatPanel";

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <>
      <dt className="text-muted-foreground">{k}</dt>
      <dd className={mono ? "break-all font-mono text-[10px]" : ""}>{v}</dd>
    </>
  );
}

function Section({ title, tone, children }: { title: string; tone: "local" | "cloud" | "primary"; children: ReactNode }) {
  const bar = tone === "local" ? "border-l-local" : tone === "cloud" ? "border-l-cloud" : "border-l-accent";
  return (
    <section className={`border-l-[3px] ${bar} pl-2.5`}>
      <h4 className="mb-1.5 text-[9px] font-bold uppercase tracking-[1.2px] text-muted-foreground">{title}</h4>
      {children}
    </section>
  );
}

const short = (h: string) => (h.length > 14 ? `${h.slice(0, 12)}…` : h);

function colourOf(w: Wish, role: "body" | "border" | "pallu") {
  return w.colours.find((c) => c.role === role)?.name ?? "—";
}

const SOURCE_LABEL: Record<CatalogueEntry["source"], string> = {
  cloud: "read by cloud Gemini (call B)",
  operator: "checked by the operator",
  on_device_provisional: "measured on a device, unchecked",
};

/** Where an entry lives, from its clipPath convention (catalogue-store.ts). */
function savedHere(e: CatalogueEntry) {
  return e.clipPath.startsWith("session:") || e.clipPath.startsWith("still:");
}

export function DealPanel({
  chat,
  entries,
  leftPhone,
  leftShop,
}: {
  chat: WebChatState | undefined;
  entries: CatalogueEntry[];
  leftPhone: number;
  leftShop: number;
}) {
  const wish = chat?.wish ?? null;
  const chosen = chat?.ranking?.results.find((r) => r.entry.id === chat.chosenId)?.entry ?? null;
  const m = chat?.mandates ?? null;
  const local = entries.filter(savedHere).length;
  const madeBy =
    chat?.wishSource === "code"
      ? "code on this device (no model)"
      : chat?.wishSource === "on_device"
        ? "Gemini Nano · inferenceSource on_device"
        : chat?.wishSource === "in_cloud"
          ? "cloud · inferenceSource in_cloud"
          : "—";

  return (
    <div className="mt-3 w-full rounded-[14px] border border-border bg-surface p-3 text-[10.5px] leading-[1.45] text-foreground" data-testid="deal-panel">
      <h3 className="mb-2.5 font-display text-[14px] font-semibold">What&apos;s on the table</h3>
      <div className="space-y-3">
        <Section title="Her side · stays in her browser" tone="local">
          <dl className="grid grid-cols-[78px_1fr] gap-x-2 gap-y-0.5">
            {wish ? (
              <>
                <Row k="Body" v={colourOf(wish, "body")} />
                <Row k="Border" v={`${colourOf(wish, "border")} · ${wish.borderType}`} />
                <Row k="Pallu" v={colourOf(wish, "pallu")} />
                <Row k="Fabric" v={wish.fabric} />
                <Row k="Motifs" v={wish.motifs.join(", ") || "—"} />
                <Row k="Zari" v={wish.zari} />
                <Row k="Made by" v={madeBy} />
              </>
            ) : (
              <Row k="Wish" v="none yet" />
            )}
            <Row k="Photo" v={chat?.crop ? `${chat.crop.width}×${chat.crop.height}px · ${formatBytes(chat.crop.bytes)} · kept here` : "none"} />
            <Row k="Left browser" v={formatBytes(leftPhone)} />
          </dl>
        </Section>

        <Section title="His side · public catalogue" tone="cloud">
          <dl className="grid grid-cols-[78px_1fr] gap-x-2 gap-y-0.5">
            <Row k="Catalogue" v={`${entries.length} entries · ${entries.length - local} published · ${local} saved in this browser`} />
            {chosen ? (
              <>
                <Row k="Chosen" v={chosen.id} mono />
                <Row k="Seller" v={chosen.sellerName} />
                <Row k="Price" v={chosen.priceInr > 0 ? `₹${chosen.priceInr.toLocaleString("en-IN")}` : "not set"} />
                <Row k="Clip" v={`${chosen.clipPath.split("/").pop()} · ${chosen.startSec}–${chosen.endSec}s · best ${chosen.bestSec}s`} />
                <Row k="Labels" v={`${chosen.fabric} · ${chosen.borderType} border · ${chosen.motifs.join(", ") || "no motifs"} · zari ${chosen.zari}`} />
                <Row k="Source" v={SOURCE_LABEL[chosen.source]} />
              </>
            ) : (
              <Row k="Chosen" v="nothing yet" />
            )}
            <Row k="Left shop" v={formatBytes(leftShop)} />
          </dl>
        </Section>

        <Section title="The deal · test mode, no money moves" tone="primary">
          {m ? (
            <dl className="grid grid-cols-[78px_1fr] gap-x-2 gap-y-0.5">
              <Row k="Intent" v={`${m.verified.intent ? "✓ verified" : "✗ failed"} · signed by her test key`} />
              <Row k="Buyer key" v={short(m.intent.payload.buyerKeyId)} mono />
              <Row k="Cart" v={`${m.verified.cart ? "✓ verified" : "✗ failed"} · ${m.cart.payload.entryId}`} />
              <Row k="Amount" v={`₹${m.cart.payload.priceInr.toLocaleString("en-IN")} ${m.cart.payload.currency} · opens at ${m.cart.payload.bestSec}s`} />
              <Row k="Intent hash" v={short(m.cart.payload.intentHash)} mono />
              <Row k="Payment" v={`agent present · sent: ${String(m.payment.sent)}`} />
              <Row k="Cart hash" v={short(m.payment.cartHash)} mono />
              <Row k="Signed" v={`${m.signedMs} ms in this browser · 0 B sent`} />
            </dl>
          ) : (
            <p className="text-muted-foreground">Nothing approved yet. Choose a match in the chat to approve it.</p>
          )}
        </Section>
      </div>
    </div>
  );
}
