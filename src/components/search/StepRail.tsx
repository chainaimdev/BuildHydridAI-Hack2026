"use client";

import { cn } from "@/lib/utils";

export const BUYER_STEPS = ["Photo", "Memory", "Wish", "Matches", "Approve"] as const;

/** Where she is in the five steps. Purely indicative; the flow drives it. */
export function StepRail({ step }: { step: number }) {
  return (
    <ol className="mb-3.5 flex flex-wrap gap-1.5" aria-label="Steps">
      {BUYER_STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < step;
        const now = n === step;
        return (
          <li
            key={label}
            aria-current={now ? "step" : undefined}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px]",
              now ? "border-accent bg-accent-soft text-primary" : done ? "border-border text-foreground" : "border-border text-idle",
            )}
          >
            <span
              className={cn(
                "grid size-4 place-items-center rounded-full text-[9px] font-semibold",
                now ? "bg-accent text-white" : done ? "bg-local text-white" : "bg-subtle-hover text-muted-foreground",
              )}
            >
              {done ? "✓" : n}
            </span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}
