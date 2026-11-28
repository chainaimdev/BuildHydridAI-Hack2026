"use client";

import type { DemoUser } from "@/lib/hybrid/types";
import { HybridProvider } from "@/state/hybrid-store";
import { TopBar, OfflineBanner } from "@/components/shell/TopBar";
import { HistorySidebar } from "@/components/shell/HistorySidebar";
import { InspectorDrawer } from "@/components/shell/InspectorDrawer";
import { Workspace } from "@/components/workspace/Workspace";
import { ConsentDialog } from "@/components/common/ConsentDialog";

/** The signed-in app. Rendered by "/" and "/workspace" so a static, single-page host works too. */
export function WorkspaceShell({ user }: { user: DemoUser }) {
  return (
    <HybridProvider user={user}>
      <div className="flex h-full flex-col">
        <TopBar />
        <OfflineBanner />
        <div className="flex min-h-0 flex-1">
          <HistorySidebar />
          <Workspace />
          <InspectorDrawer />
        </div>
      </div>
      <ConsentDialog />
    </HybridProvider>
  );
}
