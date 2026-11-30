"use client";

import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as ProgressPrimitive from "@radix-ui/react-progress";
import { cn } from "@/lib/utils";

/**
 * Shared presentational primitives.
 *
 * Every colour here is a theme token from app/globals.css, never a literal:
 * the thirteen palettes include a dark one (Midnight), where a baked-in light hex
 * stays stubbornly light. The *-ink and *-border tokens exist for exactly the
 * places that used to hold hexes — soft status backgrounds needing readable
 * text and a hairline edge in both light and dark palettes.
 *
 * The exported API is unchanged, which is why re-skinning did not touch the
 * call sites in the modules and feature components.
 */

/* ---------- Pill ----------
   The quiet rounded label beside a view's intro ("Live trace · 8 steps").
   Informational only — never a control. */
export function Pill({ className, ...p }: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full border border-border bg-surface px-[15px] py-2.5 text-[12px] text-muted-foreground",
        className,
      )}
      {...p}
    />
  );
}

/* ---------- Card ---------- */
export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-card border border-border bg-surface shadow-card", className)} {...p} />;
}
export function CardHeader({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-[18px]", className)}
      {...p}
    />
  );
}
export function CardTitle({ className, ...p }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn("font-display text-[19px] font-semibold tracking-[-0.01em] text-foreground", className)} {...p} />;
}
export function CardBody({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 py-4", className)} {...p} />;
}

/* ---------- Status dot ---------- */
export type Tone = "local" | "cloud" | "danger" | "idle" | "primary";
const toneBg: Record<Tone, string> = {
  local: "bg-local",
  cloud: "bg-cloud",
  danger: "bg-danger",
  idle: "bg-idle",
  primary: "bg-primary",
};
export function Dot({ tone, className }: { tone: Tone; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", toneBg[tone], className)} />;
}

/* ---------- Badge ---------- */
const badgeTone: Record<Tone, string> = {
  local: "border-local-border bg-local-soft text-local-ink",
  cloud: "border-cloud-border bg-cloud-soft text-cloud-ink",
  danger: "border-danger-border bg-danger-soft text-danger",
  idle: "border-border bg-muted text-muted-foreground",
  primary: "border-accent/30 bg-primary-soft text-primary",
};
export function Badge({
  tone = "idle",
  dot = false,
  className,
  children,
}: {
  tone?: Tone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-[3px] text-[11px] font-semibold leading-5",
        badgeTone[tone],
        className,
      )}
    >
      {dot && <Dot tone={tone} />}
      {children}
    </span>
  );
}

/* ---------- Switch ---------- */
export function Switch({
  checked,
  onCheckedChange,
  id,
  disabled,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  id?: string;
  disabled?: boolean;
}) {
  return (
    <SwitchPrimitive.Root
      id={id}
      checked={checked}
      disabled={disabled}
      onCheckedChange={onCheckedChange}
      className="peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent bg-switch-track transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 data-[state=checked]:bg-primary"
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block size-4 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0.5" />
    </SwitchPrimitive.Root>
  );
}

/* ---------- Progress ---------- */
export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <ProgressPrimitive.Root
      value={value}
      className={cn("relative h-[5px] w-full overflow-hidden rounded-full bg-subtle-hover", className)}
    >
      <ProgressPrimitive.Indicator
        className="h-full rounded-full bg-accent transition-transform duration-150"
        style={{ transform: `translateX(-${100 - value}%)` }}
      />
    </ProgressPrimitive.Root>
  );
}

/* ---------- Segmented control ---------- */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  size = "default",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode; hint?: string }[];
  ariaLabel: string;
  size?: "default" | "sm";
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex rounded-full border border-border bg-muted p-0.5">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.hint}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5",
              size === "sm" ? "h-7 px-2.5 text-[11.5px]" : "h-8 px-3.5 text-[12.5px]",
              active ? "bg-surface text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Label ---------- */
export function FieldLabel({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground", className)} {...p} />;
}

/* ---------- Toggle chip ---------- */
export function Chip({
  active,
  onClick,
  children,
  className,
  title,
}: {
  active?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      title={title}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-accent bg-accent-soft font-semibold text-primary"
          : "border-border bg-surface text-muted-foreground hover:bg-muted hover:text-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}

/* ---------- Number stepper ----------
   No call sites today (the shop code that used it is gone). Kept and
   token-cleaned rather than deleted, because removing it is a code-shape
   decision for the clean-up noted in PROJECT_CONTEXT, not a re-skin. */
export function Stepper({
  value,
  onChange,
  min = 1,
  max = 5,
  step = 1,
  unit,
  ariaLabel,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  ariaLabel: string;
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  return (
    <div className="inline-flex h-9 items-center rounded-[9px] border border-border bg-surface" role="group" aria-label={ariaLabel}>
      <button
        type="button"
        aria-label="Decrease"
        disabled={value <= min}
        onClick={() => onChange(clamp(value - step))}
        className="h-full w-9 text-[16px] text-muted-foreground hover:text-foreground disabled:opacity-40"
      >
        −
      </button>
      <span className="min-w-14 border-x border-border px-2 text-center font-mono text-[13.5px]" aria-live="polite">
        {value}
        {unit ? ` ${unit}` : ""}
      </span>
      <button
        type="button"
        aria-label="Increase"
        disabled={value >= max}
        onClick={() => onChange(clamp(value + step))}
        className="h-full w-9 text-[16px] text-muted-foreground hover:text-foreground disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}

/* ---------- Text input ---------- */
export const inputClass =
  "block w-full rounded-[9px] border border-border bg-surface px-3 py-2 text-[13.5px] leading-relaxed placeholder:text-idle focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/20";
