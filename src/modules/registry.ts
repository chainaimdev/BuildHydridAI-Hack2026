import type { WorkspaceModule } from "./types";
import { sareeSearchModule } from "./saree-search";
import { catalogueIndexModule } from "./catalogue-index";
import { howItWorksModule } from "./how-it-works";

/**
 * Register workspace tabs here. The first one is the landing tab.
 *
 * Order is How it works -> Seller -> Buyer: a first-time visitor (or a judge)
 * lands on the explainer, which is the entry's argument, and walks forward into
 * the two sides of it. Module IDS ARE NOT TAB LABELS and must not be renamed:
 * `saree-search` is pinned in lib/pudavai/gate.ts (SEARCH_MODULE_ID) and both
 * ids are used to filter the call log, so the gate and the byte counters follow
 * them.
 *
 * The shell's shopping tabs were deleted with the rest of the HybridCart shop
 * code per Design V3.1 §4.
 */
export const MODULES: WorkspaceModule[] = [howItWorksModule, catalogueIndexModule, sareeSearchModule];

export function getModule(id: string): WorkspaceModule {
  return MODULES.find((m) => m.id === id) ?? MODULES[0];
}
