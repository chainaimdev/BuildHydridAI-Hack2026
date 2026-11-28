"use client";

import { Check, Cpu, Store, UserRound, X } from "lucide-react";
import type { MatchedOption } from "@/lib/hybrid/types";
import { Badge, Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { inr } from "@/lib/shop/catalog";
import { cn } from "@/lib/utils";

export function OptionCard({
  option,
  rank,
  foundBy,
  onChoose,
}: {
  option: MatchedOption;
  rank: number;
  foundBy: "on_device" | "in_cloud" | null;
  onChoose: () => void;
}) {
  const p = option.product;
  const from = Math.min(...p.quotes.map((q) => q.unitPrice));
  return (
    <Card className="flex flex-col">
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div className="min-w-0">
          <p className="text-[11.5px] font-medium uppercase tracking-wide text-muted-foreground">
            #{rank} · {p.brand} · {p.type}
          </p>
          <h3 className="mt-0.5 text-[14.5px] font-semibold leading-snug">{p.name}</h3>
        </div>
        <div className="text-right">
          <p className="font-mono text-[15px] font-semibold">{inr(from)}</p>
          <p className="text-[11.5px] text-muted-foreground">{p.unit === "metre" ? "per metre" : "from"}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 px-4 pt-2.5">
        {foundBy && (
          <Badge tone={foundBy === "on_device" ? "local" : "cloud"} dot>
            {foundBy === "on_device" ? "Found on device" : "Found by cloud"}
          </Badge>
        )}
        <Badge tone="local">
          <Cpu className="size-3" /> Ranked on device
        </Badge>
        {option.profileBoost > 0 && (
          <Badge tone="primary" className="max-w-full">
            <UserRound className="size-3" /> Fits your profile
          </Badge>
        )}
      </div>

      <div className="px-4 pb-3 pt-3">
        <div className="flex items-center justify-between text-[12px] text-muted-foreground">
          <span>Requirement match</span>
          <span className="font-mono text-foreground">{option.score}%</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
          <div className={cn("h-full rounded-full", option.score >= 75 ? "bg-local" : "bg-cloud")} style={{ width: `${option.score}%` }} />
        </div>
        <ul className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px]">
          {option.reasons.map((r) => (
            <li key={r.label} className={cn("flex items-center gap-1", r.ok ? "text-foreground" : "text-muted-foreground")}>
              {r.ok ? <Check className="size-3 text-local" /> : <X className="size-3 text-danger" />} {r.label}
            </li>
          ))}
        </ul>
        {option.profileReasons.length > 0 && (
          <p className="mt-2 text-[12px] text-primary">{option.profileReasons.join(" · ")}</p>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border px-4 py-2.5">
        <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
          <Store className="size-3.5" /> {p.quotes.length} demo seller quotes · best {inr(option.bestQuote.unitPrice)}
        </span>
        <Button size="sm" onClick={onChoose}>
          Choose
        </Button>
      </div>
    </Card>
  );
}
