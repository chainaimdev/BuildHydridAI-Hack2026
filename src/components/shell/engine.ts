import type { RouteDecision } from "@/lib/hybrid/types";
import type { Tone } from "@/components/ui/primitives";

export const ENGINE_LOCAL = "On-Device Gemini Nano";
export const ENGINE_CLOUD = "Cloud Gemini · Firebase AI Logic";

export function engineView(d: RouteDecision, cloudModel: string): { tone: Tone; label: string; detail?: string } {
  if (!d.source) {
    if (d.error?.code === "needs_permission") return { tone: "cloud", label: "Cloud needs permission" };
    return { tone: "danger", label: "No engine available" };
  }
  if (d.source === "on_device") {
    if (d.waitsForDownload) return { tone: "cloud", label: ENGINE_LOCAL, detail: "waiting for download" };
    return { tone: "local", label: ENGINE_LOCAL, detail: d.isFallback ? "offline fallback" : undefined };
  }
  return { tone: "cloud", label: ENGINE_CLOUD, detail: d.isFallback ? `fallback · ${cloudModel}` : cloudModel };
}
