import type { WorkspaceModule } from "./types";
import { sareeSearchModule } from "./saree-search";
import { catalogueIndexModule } from "./catalogue-index";
import { howItWorksModule } from "./how-it-works";
import { webExperienceModule } from "./web-experience";

/**
 * Register workspace tabs here. The first one is the landing tab.
 *
 * Order follows the final UI design: Web experience -> Admin -> Buyer -> How it
 * works. A first-time visitor (or a judge) lands on Web experience, where both
 * sides of the app can be used at once (decided with the user, 30 Nov 2026); How
 * it works stays one click away, and the top bar's Help opens it.
 *
 * Module IDS ARE NOT TAB LABELS and must not be renamed:
 * `saree-search` is pinned in lib/pudavai/gate.ts (SEARCH_MODULE_ID) and both
 * ids are used to filter the call log, so the gate and the byte counters follow
 * them.
 *
 * The shell's shopping tabs were deleted with the rest of the HybridCart shop
 * code per Design V3.1 §4.
 */
export const MODULES: WorkspaceModule[] = [webExperienceModule, catalogueIndexModule, sareeSearchModule, howItWorksModule];

export function getModule(id: string): WorkspaceModule {
  return MODULES.find((m) => m.id === id) ?? MODULES[0];
}
