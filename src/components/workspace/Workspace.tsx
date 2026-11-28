"use client";

import { useHybrid } from "@/state/hybrid-store";
import { MODULES, getModule } from "@/modules/registry";
import { cn } from "@/lib/utils";

export function Workspace() {
  const h = useHybrid();
  const mod = getModule(h.moduleId);
  const Panel = mod.Panel;

  return (
    <main className="min-w-0 flex-1 overflow-y-auto">
      <div className="sticky top-0 z-10 border-b border-border bg-background/95 px-8 backdrop-blur-[2px]">
        <nav className="mx-auto flex max-w-[1040px] gap-1" role="tablist" aria-label="Workspace">
          {MODULES.map((m) => {
            const Icon = m.icon;
            const active = m.id === mod.id;
            return (
              <button
                key={m.id}
                role="tab"
                aria-selected={active}
                onClick={() => h.setModuleId(m.id)}
                className={cn(
                  "-mb-px flex h-11 items-center gap-2 border-b-2 px-3.5 text-[14px] font-medium transition-colors",
                  active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" /> {m.label}
              </button>
            );
          })}
        </nav>
      </div>
      <div className="mx-auto max-w-[1040px] space-y-5 px-8 py-6">
        <div>
          <h1 className="text-[21px] font-semibold tracking-tight">{mod.label}</h1>
          <p className="mt-0.5 text-[13.5px] text-muted-foreground">{mod.description}</p>
        </div>
        <Panel />
      </div>
    </main>
  );
}
