"use client";

import { Check, Minus, Plus } from "lucide-react";
import type { Product } from "@/lib/hybrid/types";
import { Card } from "@/components/ui/primitives";
import { inr } from "@/lib/shop/catalog";
import { matchPriorities, priorityKeys } from "@/lib/shop/match";
import { cn } from "@/lib/utils";

/** Side-by-side specs with a plain-language line under every value. Computed on device. */
export function CompareTable({ products, priorities }: { products: Product[]; priorities: string }) {
  const keys = priorityKeys(priorities);
  const rows = [...new Map(products.flatMap((p) => p.specs ?? []).map((s) => [s.key, s.label])).entries()];
  const matches = products.map((p) => matchPriorities(p, priorities));
  const bestScore = Math.max(...matches.map((m) => m.score));

  return (
    <Card className="overflow-hidden">
      <table className="w-full table-fixed text-[13px]">
        <thead>
          <tr className="border-b border-border bg-muted">
            <th className="w-40 px-4 py-3 text-left text-[12px] font-medium uppercase tracking-wide text-muted-foreground">Spec</th>
            {products.map((p) => (
              <th key={p.id} className="px-4 py-3 text-left align-top">
                <span className="block text-[11.5px] font-medium uppercase tracking-wide text-muted-foreground">{p.brand}</span>
                <span className="block text-[14px] font-semibold leading-snug">{p.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-border">
            <td className="px-4 py-3 text-muted-foreground">Price</td>
            {products.map((p) => (
              <td key={p.id} className="px-4 py-3 font-mono text-[14px] font-semibold">
                {inr(Math.min(...p.quotes.map((q) => q.unitPrice)))}
              </td>
            ))}
          </tr>
          {keys.length > 0 && (
            <tr className="border-b border-border bg-primary-soft/50">
              <td className="px-4 py-3 font-medium text-primary">Matches what you need</td>
              {matches.map((m, i) => (
                <td key={products[i].id} className="px-4 py-3">
                  <span className={cn("font-mono text-[14px] font-semibold", m.score === bestScore && m.score > 0 && "text-local")}>{m.score}%</span>
                  {m.score === bestScore && m.score > 0 && <span className="ml-2 text-[12px] text-local">Best fit</span>}
                </td>
              ))}
            </tr>
          )}
          {rows.map(([key, label]) => (
            <tr key={key} className={cn("border-b border-border", keys.includes(key) && "bg-[#fbf6ee]")}>
              <td className="px-4 py-3 align-top text-muted-foreground">
                {label}
                {keys.includes(key) && <span className="mt-0.5 block text-[11.5px] text-primary">You care about this</span>}
              </td>
              {products.map((p) => {
                const s = p.specs?.find((x) => x.key === key);
                return (
                  <td key={p.id} className="px-4 py-3 align-top">
                    {s ? (
                      <>
                        <span className="font-medium">{s.value}</span>
                        <span className="mt-0.5 block text-[12.5px] leading-snug text-muted-foreground">{s.plain}</span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="border-b border-border">
            <td className="px-4 py-3 align-top text-muted-foreground">Pros</td>
            {products.map((p) => (
              <td key={p.id} className="px-4 py-3 align-top">
                <ul className="space-y-1">
                  {p.pros?.map((x) => (
                    <li key={x} className="flex gap-1.5">
                      <Plus className="mt-0.5 size-3.5 shrink-0 text-local" /> {x}
                    </li>
                  ))}
                </ul>
              </td>
            ))}
          </tr>
          <tr>
            <td className="px-4 py-3 align-top text-muted-foreground">Cons</td>
            {products.map((p) => (
              <td key={p.id} className="px-4 py-3 align-top">
                <ul className="space-y-1">
                  {p.cons?.map((x) => (
                    <li key={x} className="flex gap-1.5">
                      <Minus className="mt-0.5 size-3.5 shrink-0 text-danger" /> {x}
                    </li>
                  ))}
                </ul>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <div className="flex items-center gap-1.5 border-t border-border px-4 py-2.5 text-[12px] text-muted-foreground">
        <Check className="size-3.5 text-local" /> Table and match scores computed on this device from the local catalog.
      </div>
    </Card>
  );
}
