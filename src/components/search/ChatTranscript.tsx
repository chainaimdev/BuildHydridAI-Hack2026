"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Check, Info } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The transcript.
 *
 * Messages are stored as small descriptors in module state, not as React
 * elements, so the conversation survives a tab switch. Anything that has to
 * render live data — the cropped photo, its measured palette — is a "photo"
 * message the parent draws through `renderPhoto`.
 */
export type ChatMessage =
  | { id: string; kind: "assistant"; text: string }
  | { id: string; kind: "user"; text: string }
  | { id: string; kind: "system"; text: string; tone: "ok" | "warn" }
  | { id: string; kind: "photo" };

/**
 * Omit across a union must distribute, or it collapses to the keys every member
 * shares — which here is just `kind`, losing `text` and `tone`.
 */
type DistributiveOmit<T, K extends keyof never> = T extends unknown ? Omit<T, K> : never;

/** A message before it is given an id. */
export type ChatDraft = DistributiveOmit<ChatMessage, "id">;

export function ChatTranscript({
  messages,
  renderPhoto,
  children,
}: {
  messages: ChatMessage[];
  renderPhoto: () => ReactNode;
  /** Quick prompts, the inline framer — anything pinned to the end of the thread. */
  children?: ReactNode;
}) {
  const endRef = useRef<HTMLDivElement>(null);

  // Follow the thread as it grows. `block: "nearest"` keeps the page still and
  // only scrolls the transcript itself.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);

  return (
    <div className="max-h-[430px] min-h-[250px] overflow-y-auto px-5 py-5">
      {messages.map((m) => {
        if (m.kind === "photo") return <div key={m.id} className="mb-3 ml-auto w-max max-w-[86%]">{renderPhoto()}</div>;
        if (m.kind === "system")
          return (
            <div
              key={m.id}
              className={cn(
                "mb-3 flex max-w-full items-start gap-2 rounded-[10px] px-3.5 py-3 text-[11.5px] font-medium leading-[1.6]",
                m.tone === "ok" ? "bg-local-soft text-local-ink" : "bg-cloud-soft text-cloud-ink",
              )}
            >
              {m.tone === "ok" ? <Check className="mt-0.5 size-3.5 shrink-0" /> : <Info className="mt-0.5 size-3.5 shrink-0" />}
              <span>{m.text}</span>
            </div>
          );
        const mine = m.kind === "user";
        return (
          <div
            key={m.id}
            className={cn(
              "mb-3 max-w-[86%] px-3.5 py-3 text-[12px] leading-[1.6]",
              mine
                ? "ml-auto w-max rounded-[14px_5px_14px_14px] bg-primary text-primary-foreground"
                : "rounded-[5px_14px_14px_14px] bg-muted text-foreground",
            )}
          >
            {m.text}
          </div>
        );
      })}
      {children}
      <div ref={endRef} />
    </div>
  );
}
