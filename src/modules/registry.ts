import type { WorkspaceModule } from "./types";
import { sareeSearchModule } from "./saree-search";
import { catalogueIndexModule } from "./catalogue-index";
import { howItWorksModule } from "./how-it-works";

/**
 * Register workspace tabs here. The first one is the default.
 * The shell's shopping tabs were deleted with the rest of the HybridCart shop
 * code per Design V3.1 §4.
 */
export const MODULES: WorkspaceModule[] = [sareeSearchModule, catalogueIndexModule, howItWorksModule];

export function getModule(id: string): WorkspaceModule {
  return MODULES.find((m) => m.id === id) ?? MODULES[0];
}
