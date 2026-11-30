"use client";

import { ArrowUpRight, ImagePlus, Loader2, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * The composer: her words, the photo button, and one action.
 *
 * `data-testid="memory-input"` stays on the textarea and `make-wish` on the
 * send button, because sending IS what makes the wish — the end-to-end test
 * drives both.
 */
export function Composer({
  value,
  onChange,
  onSend,
  onAddPhoto,
  onHelp,
  hasPhoto,
  busy,
  sendLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onAddPhoto: () => void;
  onHelp: () => void;
  hasPhoto: boolean;
  busy: boolean;
  sendLabel: string;
}) {
  const empty = value.trim().length === 0 && !hasPhoto;

  return (
    <div className="border-t border-border px-4 py-3.5">
      <label className="sr-only" htmlFor="memory">
        Describe the saree you remember
      </label>
      <textarea
        id="memory"
        data-testid="memory-input"
        rows={2}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            onSend();
          }
        }}
        placeholder="e.g. amma's blue silk, gold zari border, peacock and stripes on the pallu"
        className="min-h-[50px] w-full resize-y bg-transparent text-[12px] leading-relaxed outline-none placeholder:text-idle"
      />
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={onAddPhoto} disabled={busy}>
            <ImagePlus /> {hasPhoto ? "Change the photo" : "Add the photo"}
          </Button>
          <Button variant="outline" size="sm" onClick={onHelp} disabled={busy}>
            <PenLine /> Help me describe
          </Button>
        </div>
        <Button onClick={onSend} disabled={busy || empty} data-testid="make-wish">
          {busy ? <Loader2 className="animate-spin" /> : null}
          {sendLabel}
          {!busy && <ArrowUpRight />}
        </Button>
      </div>
    </div>
  );
}
