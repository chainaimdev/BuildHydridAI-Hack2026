"use client";

import { useHybrid } from "@/state/hybrid-store";
import { MODULES, getModule } from "@/modules/registry";
import { cn } from "@/lib/utils";
import { Pill } from "@/components/ui/primitives";

/**
 * The tab bar and the active view's intro.
 *
 * The intro (eyebrow, headline, paragraph) is rendered from the module's own
 * metadata rather than hand-written per view, so the three views stay in step
 * and a new tab gets the same treatment for free. Each Panel adds its own
 * truthful status pill — the counts and figures belong to the panel that can
 * actually measure them.
 */
export function Workspace() {
  const h = useHybrid();
  const mod = getModule(h.moduleId);
  const Panel = mod.Panel;

  return (
    <main className="min-w-0">
      <nav className="flex h-16 items-stretch gap-8 overflow-x-auto border-b border-border" role="tablist" aria-label="Views">
        {MODULES.map((m) => {
          const active = m.id === mod.id;
          return (
            <button
              key={m.id}
              role="tab"
              aria-selected={active}
              onClick={() => h.setModuleId(m.id)}
              className={cn(
                "relative shrink-0 whitespace-nowrap px-[3px] text-[14px] font-semibold transition-colors",
                active ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m.label}
              {m.kicker && <small className="ml-[7px] text-[10px] font-semibold tracking-[0.08em] text-muted-foreground opacity-80">{m.kicker}</small>}
              {active && <span aria-hidden className="absolute inset-x-0 -bottom-px h-[3px] rounded-t bg-accent" />}
            </button>
          );
        })}
      </nav>

      {/* key: re-mounts on tab change so the arrive animation replays. */}
      <div key={mod.id} className="animate-arrive pb-16 pt-8">
        {mod.layout === "stage" ? (
          // Stage views: the design's compact .st-head, styled by the .stg rules in globals.css.
          <div className="stg">
            <div className="st-head">
              <div>
                {mod.eyebrow && <p className="text-[10px] font-bold uppercase tracking-[1.8px] text-accent">{mod.eyebrow}</p>}
                <h1 className="heading whitespace-pre-line">{mod.headline ?? mod.label}</h1>
                <p className="sub text-muted-foreground">{mod.description}</p>
              </div>
              {mod.pill && <Pill>{mod.pill}</Pill>}
            </div>
          </div>
        ) : (
        /* The design's .intro: headline left, the module's status pill right,
           bottom-aligned, wrapping under the text on narrow screens. */
        <div className="mb-[26px] flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-[640px]">
            {mod.eyebrow && (
              <p className="text-[10px] font-bold uppercase tracking-[1.8px] text-accent">{mod.eyebrow}</p>
            )}
            <h1 className="mt-3 whitespace-pre-line font-display text-[clamp(28px,3.6vw,44px)] font-semibold leading-[1.08] tracking-[-1px]">
              {mod.headline ?? mod.label}
            </h1>
            <p className="mt-3 max-w-[620px] leading-[1.65] text-muted-foreground">{mod.description}</p>
          </div>
          {mod.pill && <Pill>{mod.pill}</Pill>}
        </div>
        )}
        <Panel />
      </div>
    </main>
  );
}
