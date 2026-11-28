"use client";

/**
 * Compare & Explain — side-by-side specs in plain language.
 *  - The table and "matches what you need" scores are computed on the device.
 *  - "Explain in plain language" runs on Gemini Nano by default.
 *  - "Wider market comparison" is a cloud step and asks for permission first.
 * Only catalog specs and the (redacted) priorities text are ever sent.
 */
import { Cloud, Cpu, Scale } from "lucide-react";
import type { WorkspaceModule } from "./types";
import type { Product, RunResult } from "@/lib/hybrid/types";
import { useHybrid } from "@/state/hybrid-store";
import { ELECTRONICS, getProduct, inr } from "@/lib/shop/catalog";
import { matchPriorities, priorityKeys } from "@/lib/shop/match";
import { CompareTable } from "@/components/shop/CompareTable";
import { EngineBadges, RunNotice } from "@/components/common/RunStatus";
import { Card, CardBody, CardHeader, CardTitle, Chip, FieldLabel, inputClass } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";

const EXPLAIN = "Explain in plain language";
const MARKET = "Wider market comparison";

const TYPES: { type: string; label: string }[] = [
  { type: "headphones", label: "Headphones" },
  { type: "smartphone", label: "Smartphones" },
  { type: "laptop", label: "Laptops" },
];

const PRIORITY_SAMPLES: Record<string, string[]> = {
  headphones: ["Noise cancelling for flights, long battery", "Clear calls for work meetings", "Gym use, sweat resistant, budget"],
  smartphone: ["Great camera and long software updates", "Big battery, fast charging"],
  laptop: ["Light to carry, all-day battery", "Video editing and gaming performance"],
};

function specsBlock(products: Product[]): string {
  return products
    .map((p) => {
      const price = inr(Math.min(...p.quotes.map((q) => q.unitPrice)));
      const specs = (p.specs ?? []).map((s) => `  - ${s.label}: ${s.value}`).join("\n");
      return `${p.name} (${p.brand}, ${price})\n${specs}`;
    })
    .join("\n\n");
}

/** Mock only: deterministic explanation built from catalog data. */
function mockExplain(products: Product[], priorities: string): string {
  const keys = priorityKeys(priorities);
  const lines: string[] = [];
  for (const p of products) {
    const rows = (p.specs ?? []).filter((s) => !keys.length || keys.includes(s.key));
    lines.push(`${p.name}`);
    for (const s of rows.slice(0, 4)) lines.push(`• ${s.label}: ${s.plain}`);
    lines.push("");
  }
  if (keys.length) {
    const ranked = products.map((p) => [p, matchPriorities(p, priorities).score] as const).sort((a, b) => b[1] - a[1]);
    lines.push(`Best fit for what you said: ${ranked[0][0].name} (${ranked[0][1]}% of your needs covered).`);
    const weak = ranked[0][0].cons?.[0];
    if (weak) lines.push(`Trade-off to accept: ${weak.toLowerCase()}.`);
  } else {
    lines.push("Tell me what matters to you (battery, calls, camera, weight…) for a personal recommendation.");
  }
  return lines.join("\n");
}

/** Mock only: catalog-derived positioning, clearly labelled as mock in the UI. */
function mockMarket(products: Product[]): string {
  const out = ["How these sit in their price bands (mock — live answers come from Cloud Gemini):", ""];
  for (const p of products) {
    const price = Math.min(...p.quotes.map((q) => q.unitPrice));
    const band = price < 5000 ? "entry" : price < 30000 ? "mid-range" : "premium";
    out.push(`• ${p.name}: ${band} at ${inr(price)}. Strength: ${p.pros?.[0] ?? "—"}. Watch for: ${p.cons?.[0] ?? "—"}.`);
  }
  out.push("", "Tip: compare delivered prices across the demo sellers in Shop before ordering.");
  return out.join("\n");
}

function OutputCard({ title, r }: { title: string; r: RunResult }) {
  return (
    <Card className="animate-pill-in">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <EngineBadges r={r} />
      </CardHeader>
      <CardBody>
        <pre className="whitespace-pre-wrap font-sans text-[14px] leading-relaxed">{r.text}</pre>
      </CardBody>
    </Card>
  );
}

function ComparePanel() {
  const h = useHybrid();
  const c = h.compare;
  const products = c.selected.map(getProduct).filter((p): p is Product => !!p);
  const activeType = products[0]?.type ?? "headphones";
  const ofType = ELECTRONICS.filter((p) => p.type === activeType);

  const pickType = (type: string) => {
    const ids = ELECTRONICS.filter((p) => p.type === type).slice(0, 2).map((p) => p.id);
    h.setCompare({ selected: ids, explain: null, market: null, priorities: "" });
  };
  const toggle = (id: string) => {
    const on = c.selected.includes(id);
    if (on && c.selected.length <= 2) return;
    const next = on ? c.selected.filter((x) => x !== id) : [...c.selected, id].slice(-3);
    h.setCompare({ selected: next, explain: null, market: null });
  };

  const explain = async () => {
    const res = await h.ask({
      moduleId: "compare",
      purpose: EXPLAIN,
      userText: c.priorities.trim() || "general everyday use",
      taskType: "quick",
      buildPrompt: (t, ctx) =>
        "Explain these products to a non-technical shopper in plain language. For each, say what the key specs mean in daily life. " +
        "Then name the best fit for their needs and the main trade-off. Short bullets.\n\n" +
        specsBlock(products) +
        `\n\nWhat matters to them: ${t}` +
        (ctx ? `\n${ctx}` : ""),
      mockRespond: (t) => mockExplain(products, t),
    });
    if (res) h.setCompare({ explain: res });
  };

  const market = async () => {
    const res = await h.ask({
      moduleId: "compare",
      purpose: MARKET,
      userText: c.priorities.trim() || "general everyday use",
      taskType: "deep",
      forceCloud: true,
      buildPrompt: (t) =>
        "Compare these products against the wider market in their price band. Say where each is strong or weak versus typical " +
        "alternatives, and whether the price is fair. Be factual and concise.\n\n" +
        specsBlock(products) +
        `\n\nShopper's priorities: ${t}`,
      mockRespond: () => mockMarket(products),
    });
    if (res) h.setCompare({ market: res });
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <FieldLabel className="mr-1">Category</FieldLabel>
            {TYPES.map((t) => (
              <Chip key={t.type} active={t.type === activeType} onClick={() => pickType(t.type)}>
                {t.label}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <FieldLabel className="mr-1">Compare</FieldLabel>
            {ofType.map((p) => (
              <Chip key={p.id} active={c.selected.includes(p.id)} onClick={() => toggle(p.id)} title="Select 2–3 products">
                {p.name}
              </Chip>
            ))}
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="prio">What matters to you?</FieldLabel>
            <input
              id="prio"
              value={c.priorities}
              onChange={(e) => h.setCompare({ priorities: e.target.value })}
              placeholder="e.g. noise cancelling for flights, long battery"
              className={inputClass}
            />
            <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
              <span>Try:</span>
              {(PRIORITY_SAMPLES[activeType] ?? []).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => h.setCompare({ priorities: s })}
                  className="rounded border border-border bg-muted px-2 py-0.5 text-[12px] text-foreground hover:bg-[#ece4d6]"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </CardBody>
        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">
          <Button variant="outline" onClick={market} disabled={h.running !== null}>
            <Cloud /> Wider market comparison
          </Button>
          <Button onClick={explain} disabled={h.running !== null}>
            <Cpu /> Explain in plain language
          </Button>
        </div>
      </Card>

      <CompareTable products={products} priorities={c.priorities} />

      <RunNotice purpose={EXPLAIN} />
      {c.explain && <OutputCard title="Plain-language explanation" r={c.explain} />}
      <RunNotice purpose={MARKET} />
      {c.market && <OutputCard title="Wider market comparison" r={c.market} />}
    </div>
  );
}

export const specCompareModule: WorkspaceModule = {
  id: "compare",
  label: "Compare & Explain",
  icon: Scale,
  description: "Specs side by side, explained in plain language. Computed on your device; cloud only if you allow it.",
  systemInstruction:
    "You are HybridCart AI. Explain technical product specs to a non-technical individual shopper in plain, honest language.",
  Panel: ComparePanel,
};
