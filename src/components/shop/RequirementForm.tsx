"use client";

import { Cloud, Cpu, Search, Shuffle, Loader2 } from "lucide-react";
import { useHybrid } from "@/state/hybrid-store";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle, FieldLabel, Segmented, Stepper, inputClass } from "@/components/ui/primitives";

export const SHOP_SAMPLES = [
  { label: "Office kurti", text: "Blue cotton kurti for office, size M, under ₹1,500" },
  { label: "Wedding saree", text: "Red silk saree for my cousin's wedding, budget ₹15,000" },
  { label: "Fabric for tailoring", text: "2.5 metres of Ajrakh cotton fabric to stitch a kurti, under ₹500 per metre" },
  {
    label: "With address (redaction demo)",
    text: "White linen shirt, size L, under ₹2,000. Deliver to Flat 4B, Lotus Apartments, 12 Gandhi Road, Chennai 600017, call +91 98400 12345.",
  },
];

export function RequirementForm({ onSubmit }: { onSubmit: () => void }) {
  const h = useHybrid();
  const busy = h.running !== null;
  const fabric = /fabric|metre|meter|tailor/i.test(h.input);

  return (
    <Card>
      <CardHeader>
        <CardTitle>What do you need?</CardTitle>
        <span className="text-[12px] text-muted-foreground">For you — one order, no bulk</span>
      </CardHeader>
      <CardBody className="space-y-4">
        <div className="space-y-1.5">
          <FieldLabel htmlFor="req">Your requirement</FieldLabel>
          <textarea
            id="req"
            rows={4}
            value={h.input}
            onChange={(e) => h.setInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") onSubmit();
            }}
            placeholder="Describe it in your words: item, colour, size, budget, occasion…"
            className={inputClass + " resize-y"}
          />
          <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
            <span>Try:</span>
            {SHOP_SAMPLES.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => h.setInput(s.text)}
                className="rounded border border-border bg-muted px-2 py-0.5 text-[12px] text-foreground hover:bg-[#ece4d6]"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-6">
          <div className="space-y-1.5">
            <FieldLabel>Quantity</FieldLabel>
            <div>
              <Stepper
                ariaLabel="Quantity"
                value={h.shop.quantity}
                onChange={(v) => h.setShop({ quantity: v })}
                min={fabric ? 0.5 : 1}
                max={fabric ? 10 : 5}
                step={fabric ? 0.5 : 1}
                unit={fabric ? "m" : undefined}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <FieldLabel>Engine</FieldLabel>
            <div>
              <Segmented
                ariaLabel="Inference mode"
                size="sm"
                value={h.toggle}
                onChange={h.setToggle}
                options={[
                  { value: "auto", label: <><Shuffle /> Auto</>, hint: "On-device first; cloud only with your permission" },
                  { value: "local", label: <><Cpu /> Local</>, hint: "ONLY_ON_DEVICE" },
                  { value: "cloud", label: <><Cloud /> Cloud</>, hint: "ONLY_IN_CLOUD (asks permission)" },
                ]}
              />
            </div>
          </div>
        </div>
      </CardBody>
      <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
        <p className="text-[12px] text-muted-foreground">
          Personal details in your text are removed automatically before anything reaches the cloud.
        </p>
        <Button onClick={onSubmit} disabled={!h.input.trim() || busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Search />} Find options
        </Button>
      </div>
    </Card>
  );
}
