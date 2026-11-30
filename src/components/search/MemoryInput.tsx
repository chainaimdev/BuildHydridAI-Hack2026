"use client";

import { Lock } from "lucide-react";
import { FieldLabel, inputClass } from "@/components/ui/primitives";

/**
 * Step 2: what she remembers. Optional. Read only by the on-device model (or by
 * code, in manual mode).
 *
 * SUPERSEDED by components/search/Composer, which is what the Buyer tab renders
 * now. Kept because removing a component is a code-shape decision for the
 * clean-up noted in PROJECT_CONTEXT, not part of a re-skin — but the
 * `memory-input` test id has been removed so exactly one element in the app
 * carries it.
 */
export function MemoryInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <FieldLabel htmlFor="memory">What do you remember about it? (optional)</FieldLabel>
      <textarea
        id="memory"
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="e.g. My amma wore a maroon silk with a gold zari border and mango buttas at my cousin's wedding"
        className={inputClass}
      />
      <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
        <Lock className="size-3" /> Stays on this device. The wish keeps only choices from fixed lists, so names, places and stories can&apos;t get into it.
      </p>
    </div>
  );
}
