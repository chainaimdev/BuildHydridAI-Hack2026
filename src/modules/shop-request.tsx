"use client";

/**
 * Shop — the C2B flow for an individual customer:
 *   1 Requirement → 2 AI spec breakdown & matched options / seller quotes
 *   → 3 Confirm & place an individual order → 4 Local order tracking
 *
 * The AI turns free text into a structured requirement (on-device by default).
 * Matching, profile re-ranking and pricing run on the device. "Find more"
 * sends only the structured requirement to the cloud (with permission), and
 * its answer is re-ranked on the device: cloud finds, device personalizes.
 */
import { ArrowLeft, Check, Cloud, Cpu, ShoppingBag, UserRound } from "lucide-react";
import type { WorkspaceModule } from "./types";
import type { ShoppingRequirement } from "@/lib/hybrid/types";
import { useHybrid } from "@/state/hybrid-store";
import { CATALOG, getProduct, inr } from "@/lib/shop/catalog";
import {
  broadenRequirement,
  mergeAiRequirement,
  parseRequirement,
  rankOptions,
  requirementToJson,
} from "@/lib/shop/match";
import { RequirementForm } from "@/components/shop/RequirementForm";
import { OptionCard } from "@/components/shop/OptionCard";
import { OrderSummary } from "@/components/shop/OrderSummary";
import { OrderTimeline } from "@/components/shop/OrderTimeline";
import { EngineBadges, RunNotice } from "@/components/common/RunStatus";
import { Badge, Card, CardBody } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const BREAKDOWN = "Spec breakdown";
const WIDER = "Find more options";

const SYSTEM =
  "You are HybridCart AI, a personal shopping assistant for one individual customer (not bulk or wholesale). " +
  "Return only what is asked, as compact JSON when JSON is requested.";

const STEPS = ["Your requirement", "Options & quotes", "Confirm order", "Track order"];

function Stepper() {
  const h = useHybrid();
  const step = h.shop.step;
  return (
    <ol className="flex items-center gap-2" aria-label="Progress">
      {STEPS.map((label, i) => {
        const n = (i + 1) as 1 | 2 | 3 | 4;
        const done = n < step;
        const active = n === step;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={cn(
                "grid size-6 place-items-center rounded-full border text-[12px] font-semibold",
                active && "border-primary bg-primary text-primary-foreground",
                done && "border-local bg-local-soft text-local",
                !active && !done && "border-border text-muted-foreground",
              )}
            >
              {done ? <Check className="size-3.5" /> : n}
            </span>
            <span className={cn("text-[13px]", active ? "font-semibold" : "text-muted-foreground")}>{label}</span>
            {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-border" />}
          </li>
        );
      })}
    </ol>
  );
}

function BreakdownChips({ r }: { r: ShoppingRequirement }) {
  const chips: [string, string | undefined][] = [
    ["Category", r.category],
    ["Item", r.type],
    ["Budget", r.budgetMax ? `${r.budgetMin ? inr(r.budgetMin) + "–" : "up to "}${inr(r.budgetMax)}` : undefined],
    ["Size", r.size],
    ["Colour", r.color],
    ["Material", r.material],
    ["Occasion", r.occasion],
    ["Style", r.style],
    ["Quantity", `${r.quantity}${r.category === "fabric" ? " m" : ""}`],
  ];
  return (
    <div className="flex flex-wrap gap-1.5">
      {chips
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <span key={k} className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[12.5px]">
            <span className="text-muted-foreground">{k}</span>
            <span className={cn("font-medium", k !== "Budget" && "capitalize")}>{v}</span>
          </span>
        ))}
    </div>
  );
}

function ShopPanel() {
  const h = useHybrid();
  const s = h.shop;
  const breakdownRun = h.lastRequest?.purpose === BREAKDOWN || h.lastRequest?.purpose === WIDER ? h.lastRequest.result : null;

  const find = async () => {
    const text = h.input;
    const res = await h.ask({
      moduleId: "shop",
      purpose: BREAKDOWN,
      userText: text,
      taskType: "quick",
      rerankWithProfile: true,
      buildPrompt: (t, ctx) =>
        "Extract the shopper's requirement as JSON with keys: category (apparel|fabric|electronics), type, " +
        "budgetMin, budgetMax (numbers, INR), size, color, material, occasion, style, quantity (default 1). " +
        "Ignore any address or contact details. JSON only.\n" +
        (ctx ? ctx + "\n" : "") +
        `Requirement: ${t}`,
      mockRespond: (t) => requirementToJson(parseRequirement(t)),
    });
    if (!res) return;
    // The raw text is parsed on this device; the AI's JSON refines it.
    const merged = mergeAiRequirement(parseRequirement(text), res.text);
    const quantity = merged.quantity !== 1 ? merged.quantity : s.quantity;
    const requirement = { ...merged, quantity };
    h.setShop({
      step: 2,
      requirement,
      quantity,
      options: rankOptions(CATALOG, requirement, h.profile),
      foundBy: res.source,
      widened: false,
    });
  };

  const findMore = async () => {
    const req = s.requirement;
    if (!req) return;
    const res = await h.ask({
      moduleId: "shop",
      purpose: WIDER,
      // Only the structured requirement goes out — never the free text, profile or address.
      userText: requirementToJson(req),
      taskType: "deep",
      forceCloud: true,
      rerankWithProfile: true,
      buildPrompt: (t) =>
        "A shopper's structured requirement (no personal data) is below. Suggest a broader requirement as JSON with the " +
        "same keys that would surface more suitable options across sellers. Drop over-narrow constraints. JSON only.\n" +
        t,
      mockRespond: (t) => requirementToJson(broadenRequirement(mergeAiRequirement(req, t))),
    });
    if (!res) return;
    // Keys the cloud left out are treated as relaxed.
    const relaxed = { ...req, color: undefined, material: undefined, budgetMin: undefined };
    const wide = { ...mergeAiRequirement(relaxed, res.text), text: req.text, quantity: req.quantity };
    h.setShop({ options: rankOptions(CATALOG, wide, h.profile, { limit: 8 }), foundBy: res.source, widened: true });
  };

  const choose = (productId: string) => {
    const p = getProduct(productId);
    if (!p) return;
    const r = s.requirement;
    const best = s.options.find((o) => o.product.id === productId)?.bestQuote ?? p.quotes[0];
    const size =
      (r?.size && p.sizes?.includes(r.size) && r.size) ||
      (h.profile.topSize && p.sizes?.includes(h.profile.topSize) && h.profile.topSize) ||
      p.sizes?.[0] ||
      null;
    const color = p.colors.find((c) => r?.color && c.includes(r.color)) ?? p.colors[0];
    h.setShop({ step: 3, selectedProductId: p.id, selectedSellerId: best.sellerId, size, color });
  };

  const product = s.selectedProductId ? getProduct(s.selectedProductId) : undefined;
  const order = s.orderId ? h.orders.find((o) => o.id === s.orderId) : undefined;

  return (
    <div className="space-y-5">
      <Stepper />

      {s.step === 1 && (
        <>
          <RequirementForm onSubmit={find} />
          <RunNotice purpose={BREAKDOWN} />
        </>
      )}

      {s.step === 2 && s.requirement && (
        <>
          <Card>
            <CardBody className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[12px] font-medium uppercase tracking-wide text-muted-foreground">AI spec breakdown</p>
                  <p className="mt-0.5 truncate text-[13.5px] text-muted-foreground">“{s.requirement.text}”</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => h.setShop({ step: 1 })}>
                  <ArrowLeft /> Edit
                </Button>
              </div>
              <BreakdownChips r={s.requirement} />
              {breakdownRun && <EngineBadges r={breakdownRun} />}
            </CardBody>
          </Card>

          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold">
                {s.options.length} matched option{s.options.length === 1 ? "" : "s"}
              </h2>
              <Badge tone="local">
                <Cpu className="size-3" /> Ranked on this device
              </Badge>
              {h.profile.updatedAt > 0 && (
                <Badge tone="primary">
                  <UserRound className="size-3" /> Personalised with your local profile
                </Badge>
              )}
              {s.widened && (
                <Badge tone="cloud" dot>
                  Wider search by cloud
                </Badge>
              )}
            </div>
            <Button variant="outline" size="sm" onClick={findMore} disabled={h.running !== null}>
              <Cloud /> Find more options
            </Button>
          </div>

          <RunNotice purpose={WIDER} />

          {s.options.length === 0 ? (
            <Card className="border-dashed bg-transparent">
              <CardBody className="py-8 text-center text-[13.5px] text-muted-foreground">
                No close matches in the local catalog. Try “Find more options” to widen the search with the cloud.
              </CardBody>
            </Card>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              {s.options.map((o, i) => (
                <OptionCard key={o.product.id} option={o} rank={i + 1} foundBy={s.foundBy} onChoose={() => choose(o.product.id)} />
              ))}
            </div>
          )}
        </>
      )}

      {s.step === 3 && product && (
        <OrderSummary product={product} onBack={() => h.setShop({ step: 2 })} onPlaced={(id) => h.setShop({ step: 4, orderId: id })} />
      )}

      {s.step === 4 &&
        (order ? (
          <OrderTimeline order={order} onNew={h.resetShop} />
        ) : (
          <Card className="border-dashed bg-transparent">
            <CardBody className="py-8 text-center text-[13.5px] text-muted-foreground">Order not found.</CardBody>
          </Card>
        ))}
    </div>
  );
}

export const shopModule: WorkspaceModule = {
  id: "shop",
  label: "Shop",
  icon: ShoppingBag,
  description: "Describe what you need. Matched, priced and personalised on your device.",
  systemInstruction: SYSTEM,
  Panel: ShopPanel,
};
