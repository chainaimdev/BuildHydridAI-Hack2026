"use client";

import { useState } from "react";
import type { DemoUser } from "@/lib/hybrid/types";
import { HybridProvider } from "@/state/hybrid-store";
import { ToastProvider } from "@/components/ui/toast";
import { TopBar, OfflineBanner } from "@/components/shell/TopBar";
import { HistorySidebar } from "@/components/shell/HistorySidebar";
import { InspectorDrawer } from "@/components/shell/InspectorDrawer";
import { Workspace } from "@/components/workspace/Workspace";
import { ConsentDialog } from "@/components/common/ConsentDialog";

/**
 * The signed-in app. Rendered by "/" and "/workspace" so a static, single-page
 * host works too.
 *
 * Layout follows the design's centred 1320px column. The two technical panels
 * have no column of their own in that layout, so each is a side panel: docked
 * beside the content on a wide screen, a slide-over below `xl`. One DOM node
 * either way — the switch is CSS, so nothing re-mounts on resize and neither
 * panel's state is tied to the viewport.
 *
 * History opens on demand (local state — it is a view preference, not app
 * state). The Inspector keeps reading `inspectorOpen` from the store, so its
 * default and the toggle behaviour are unchanged.
 */
export function WorkspaceShell({ user }: { user: DemoUser }) {
  const [historyOpen, setHistoryOpen] = useState(false);

  return (
    <HybridProvider user={user}>
      <ToastProvider>
        <div className="flex min-h-full">
          <div className="min-w-0 flex-1">
            <div className="mx-auto w-full max-w-[1320px] px-4 sm:px-8">
              <TopBar historyOpen={historyOpen} onToggleHistory={() => setHistoryOpen((v) => !v)} />
            </div>
            <OfflineBanner />
            <div className="mx-auto w-full max-w-[1320px] px-4 sm:px-8">
              <Workspace />
            </div>
          </div>
          <InspectorDrawer />
        </div>
        <HistorySidebar open={historyOpen} onClose={() => setHistoryOpen(false)} />
        <ConsentDialog />
      </ToastProvider>
    </HybridProvider>
  );
}
