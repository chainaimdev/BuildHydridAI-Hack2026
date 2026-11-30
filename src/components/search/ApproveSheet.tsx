"use client";

import { useState } from "react";
import { BadgeCheck, FlaskConical, Loader2, PenLine, XCircle } from "lucide-react";
import type { CatalogueEntry, Wish } from "@/lib/hybrid/types";
import { generateTestKey } from "@/lib/mandate/sign";
import { buildIntentMandate, verifyIntentMandate, type IntentMandate } from "@/lib/mandate/intent";
import { buildCartMandate, buildPaymentMandate, verifyCartMandate, type CartMandate, type PaymentMandate } from "@/lib/mandate/cart";
import { Badge, Card, CardBody, CardHeader, CardTitle } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";

export interface Mandates {
  intent: IntentMandate;
  cart: CartMandate;
  payment: PaymentMandate;
  verified: { intent: boolean; cart: boolean };
  /** Wall-clock time to generate the keys, sign and verify, measured here. */
  signedMs: number;
}

/** Step 5: she sees the item, price and her wish; approving signs test-mode mandates in this browser. */
export function ApproveSheet({
  entry,
  wish,
  mandates,
  onSigned,
}: {
  entry: CatalogueEntry;
  wish: Wish;
  mandates: Mandates | null;
  onSigned: (m: Mandates) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const approve = async () => {
    setBusy(true);
    setErr(null);
    // Measured, not claimed: the reference design asserted "< 50 ms" for this.
    const started = performance.now();
    try {
      // Throwaway test keys, generated here and never stored or sent.
      const buyer = await generateTestKey("buyer (test)");
      const seller = await generateTestKey(`seller ${entry.sellerName} (test, generated in this browser)`);
      const intent = await buildIntentMandate(wish, buyer);
      const cart = await buildCartMandate({ entry, intent, seller, buyer });
      const payment = await buildPaymentMandate(cart);
      const verified = { intent: await verifyIntentMandate(intent), cart: await verifyCartMandate(cart, intent) };
      onSigned({ intent, cart, payment, verified, signedMs: Math.round(performance.now() - started) });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Signing failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card data-testid="approve-sheet">
      <CardHeader>
        <CardTitle>Approve</CardTitle>
        <Badge tone="cloud">
          <FlaskConical className="size-3" /> Test mode · no money moves
        </Badge>
      </CardHeader>
      <CardBody className="space-y-3 text-[13.5px]">
        <dl className="grid grid-cols-[120px_1fr] gap-y-1.5">
          <dt className="text-muted-foreground">Saree</dt>
          <dd className="font-mono text-[12.5px]">{entry.id}</dd>
          <dt className="text-muted-foreground">Seller</dt>
          <dd>{entry.sellerName}</dd>
          <dt className="text-muted-foreground">Price</dt>
          <dd className="font-mono">₹{entry.priceInr.toLocaleString("en-IN")}</dd>
          <dt className="text-muted-foreground">Best second</dt>
          <dd className="font-mono">{entry.bestSec}s</dd>
          <dt className="text-muted-foreground">Your wish</dt>
          <dd className="text-[12.5px]">
            {wish.colours.map((c) => `${c.role} ${c.name}`).join(", ") || "no colours"} · {wish.fabric} · {wish.borderType} border ·{" "}
            {wish.motifs.join(", ") || "no motifs"} · zari {wish.zari} · {wish.occasion}
          </dd>
        </dl>

        {!mandates ? (
          <Button onClick={approve} disabled={busy} data-testid="approve">
            {busy ? <Loader2 className="animate-spin" /> : <PenLine />} Approve and sign (test mode)
          </Button>
        ) : (
          <div className="space-y-2" data-testid="mandates">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone={mandates.verified.intent ? "local" : "danger"}>
                {mandates.verified.intent ? <BadgeCheck className="size-3" /> : <XCircle className="size-3" />} Intent mandate{" "}
                {mandates.verified.intent ? "verified" : "failed"}
              </Badge>
              <Badge tone={mandates.verified.cart ? "local" : "danger"}>
                {mandates.verified.cart ? <BadgeCheck className="size-3" /> : <XCircle className="size-3" />} Cart mandate{" "}
                {mandates.verified.cart ? "verified" : "failed"}
              </Badge>
              <Badge tone="idle">Payment mandate shown, not sent</Badge>
              <Badge tone="idle">
                signed in <span className="font-mono">{mandates.signedMs} ms</span> · 0 B sent
              </Badge>
            </div>
            {(["intent", "cart", "payment"] as const).map((k) => (
              <details key={k} className="rounded-[10px] border border-border bg-surface px-3 py-2">
                <summary className="cursor-pointer text-[12.5px] font-medium capitalize">{k} mandate</summary>
                <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all font-mono text-[11.5px] leading-relaxed">
                  {JSON.stringify(mandates[k], null, 2)}
                </pre>
              </details>
            ))}
          </div>
        )}
        {err && <p className="text-[13px] text-danger">{err}</p>}
      </CardBody>
    </Card>
  );
}
