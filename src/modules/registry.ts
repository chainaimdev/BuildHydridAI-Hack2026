import type { WorkspaceModule } from "./types";
import { sareeSearchModule } from "./saree-search";
import { catalogueIndexModule } from "./catalogue-index";
import { howItWorksModule } from "./how-it-works";

/**
 * Register workspace tabs here. The first one is the default.
 * The shell's shopping tabs (shop-request, spec-compare, profile) are unregistered
 * per Design V3.1 §4; their files stay on disk for a later clean-up.
 */
export const MODULES: WorkspaceModule[] = [sareeSearchModule, catalogueIndexModule, howItWorksModule];

export function getModule(id: string): WorkspaceModule {
  return MODULES.find((m) => m.id === id) ?? MODULES[0];
}
