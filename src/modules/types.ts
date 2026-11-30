/**
 * A WorkspaceModule is one tab of the center workspace (Find a saree, Add a
 * catalogue, How it works). Add a use case by writing one file that exports a
 * WorkspaceModule and registering it in ./registry.ts.
 *
 * Modules never call the AI directly: their Panel calls useHybrid().ask(),
 * which applies routing, cloud permission and redaction for every module.
 */
import type { ComponentType } from "react";
import type { LucideIcon } from "lucide-react";

export interface WorkspaceModule {
  id: string;
  /** Tab label. */
  label: string;
  icon: LucideIcon;
  /** Small kicker beside the tab label, e.g. "HYBRID AI". */
  kicker?: string;
  /** Small caps line above the view's headline. */
  eyebrow?: string;
  /** The view's own headline. "\n" becomes a line break. Falls back to `label`. */
  headline?: string;
  /** One paragraph under the headline. */
  description: string;
  /** Small status pill shown to the right of the intro, e.g. "Live trace · 8 steps". */
  pill?: string;
  /**
   * "intro" (default): the headline-and-pill intro above the panel.
   * "stage": the compact full-width header of the Web experience tab.
   */
  layout?: "intro" | "stage";
  /** Instruction sent with every prompt from this module (cloud and on-device). */
  systemInstruction: string;
  /** The module's UI (multi-step flows live here). */
  Panel: ComponentType;
}
