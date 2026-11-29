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
  /** One line under the workspace title. */
  description: string;
  /** Instruction sent with every prompt from this module (cloud and on-device). */
  systemInstruction: string;
  /** The module's UI (multi-step flows live here). */
  Panel: ComponentType;
}
