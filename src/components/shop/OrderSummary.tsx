"use client";

import { useState } from "react";
import { ArrowLeft, HandCoins, Loader2, Lock, MapPin, PackageCheck } from "lucide-react";
import type { Product } from "@/lib/hybrid/types";
import { useHybrid } from "@/state/hybrid-store";
import { Badge, Card, CardBody, CardHeader, CardTitle, FieldLabel, Stepper, inputClass } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { inr } from "@/lib/shop/catalog";
import { priceQuote } from "@/lib/shop/match";
import { LocalAddress } from "@/lib/shop/address";
import { cn } from "@/lib/utils";

export function OrderSummary({ product, onBack, onPlaced }: { product: Product; onBack: () => void; onPlaced: (id: string) => void }) {
  const h = useHybrid();
  const s = h.shop;
  const [address, setAddress] = useState(() => LocalAddress.get());
  const [placing, setPlacing] = useState(false);
  const seller = product.quotes.find((q) => q.sellerId === s.selectedSellerId) ?? product.quotes[0];
  const metre = product.unit === "metre";
  const q = priceQuote(seller, s.quantity);

  const place = async () => {
    setPlacing(true);
    LocalAddress.set(address.trim());
    const order = await h.placeOrder({
      productId: product.id,
      productName: product.name,
      sellerName: seller.sellerName,
      unit: product.unit,
      quantity: s.quantity,
      size: s.size ?? undefined,
      color: s.color ?? undefined,
      price: q,
    });
    setPlacing(false);
    onPlaced(order.id);
  };

  return (
    <div className="grid grid-cols-[1fr_320px] gap-5">
      <Card>
        <CardHeader>
          <CardTitle>Confirm your order</CardTitle>
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft /> Back to options
          </Button>
        </CardHeader>
        <CardBody className="space-y-5">
          <div>
            <p className="text-[11.5px] font-medium uppercase tracking-wide text-muted-foreground">
              {product.brand} · {product.type}
            </p>
            <h3 className="text-[16px] font-semibold">{product.name}</h3>
            <p className="mt-1 text-[13px] text-muted-foreground">{product.description}</p>
          </div>

          <div className="space-y-2">
            <FieldLabel>Seller quotes</FieldLabel>
            <div className="space-y-1.5" role="radiogroup" aria-label="Seller">
              {product.quotes.map((sq) => {
                const t = priceQuote(sq, s.quantity);
                const active = sq.sellerId === seller.sellerId;
                return (
                  <button
                    key={sq.sellerId}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => h.setShop({ selectedSellerId: sq.sellerId })}
                    className={cn(
                      "flex w-full items-center justify-between rounded-md border px-3 py-2.5 text-left text-[13px] transition-colors",
                      active ? "border-primary bg-primary-soft" : "border-border hover:bg-muted",
                    )}
                  >
                    <span>
                      <span className="font-medium">{sq.sellerName}</span>
                      <span className="ml-2 text-muted-foreground">
                        ★ {sq.rating} · {sq.deliveryDays} day{sq.deliveryDays > 1 ? "s" : ""} · {sq.deliveryFee ? `${inr(sq.deliveryFee)} delivery` : "free delivery"}
                      </span>
                    </span>
                    <span className="font-mono font-semibold">{inr(t.total)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-6">
            {product.sizes && (
              <div className="space-y-1.5">
                <FieldLabel htmlFor="size">Size</FieldLabel>
                <select
                  id="size"
                  value={s.size ?? ""}
                  onChange={(e) => h.setShop({ size: e.target.value })}
                  className="h-9 rounded-md border border-border bg-surface px-3 text-[13.5px]"
                >
                  {product.sizes.map((z) => (
                    <option key={z}>{z}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="space-y-1.5">
              <FieldLabel htmlFor="color">Colour</FieldLabel>
              <select
                id="color"
                value={s.color ?? ""}
                onChange={(e) => h.setShop({ color: e.target.value })}
                className="h-9 rounded-md border border-border bg-surface px-3 text-[13.5px] capitalize"
              >
                {product.colors.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Quantity</FieldLabel>
              <div>
                <Stepper
                  ariaLabel="Quantity"
                  value={s.quantity}
                  onChange={(v) => h.setShop({ quantity: v })}
                  min={metre ? 0.5 : 1}
                  max={metre ? 10 : 5}
                  step={metre ? 0.5 : 1}
                  unit={metre ? "m" : undefined}
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="addr">Delivery address</FieldLabel>
              <Badge tone="local">
                <Lock className="size-3" /> Stays on this device
              </Badge>
            </div>
            <textarea
              id="addr"
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House / flat, street, area, city, PIN"
              className={inputClass + " resize-none"}
            />
            <p className="text-[12px] text-muted-foreground">
              Saved only in this browser. It is not part of the order record, AI prompts or sync (demo).
            </p>
          </div>
        </CardBody>
      </Card>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Price</CardTitle>
          <span className="text-[12px] text-muted-foreground">{seller.sellerName.replace("Demo seller · ", "")}</span>
        </CardHeader>
        <CardBody className="space-y-2 text-[13.5px]">
          <Row label={`${inr(q.unitPrice)} × ${q.quantity}${metre ? " m" : ""}`} value={inr(q.subtotal)} />
          <Row label="Delivery" value={q.deliveryFee ? inr(q.deliveryFee) : "Free"} />
          <div className="my-2 border-t border-border" />
          <Row label="Total" value={inr(q.total)} strong />
          <div className="mt-3 flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-2 text-[12.5px]">
            <HandCoins className="size-4 text-muted-foreground" /> Pay on delivery (demo) — no payment is taken
          </div>
          <Button className="mt-3 w-full" size="lg" onClick={place} disabled={placing || !address.trim()}>
            {placing ? <Loader2 className="animate-spin" /> : <PackageCheck />} Place order
          </Button>
          {!address.trim() && (
            <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <MapPin className="size-3.5" /> Add a delivery address to continue
            </p>
          )}
          {!h.online && (
            <p className="text-[12px] text-[#8a5a12]">Offline: the order is saved now and syncs when you reconnect.</p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between", strong && "text-[15px] font-semibold")}>
      <span className={strong ? "" : "text-muted-foreground"}>{label}</span>
      <span className="font-mono">{value}</span>
    </div>
  );
}
