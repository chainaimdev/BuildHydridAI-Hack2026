/**
 * Remote Config service.
 *
 * MOCK implementation. Real swap: firebase/remote-config
 *   const rc = getRemoteConfig(app); rc.defaultConfig = REMOTE_CONFIG_DEFAULTS;
 *   await fetchAndActivate(rc); getValue(rc, "ai_cloud_model").asString() ...
 * Keep the same RemoteConfigService interface and the UI does not change.
 */
import type { RemoteConfigValues } from "@/lib/hybrid/types";

export const REMOTE_CONFIG_DEFAULTS: RemoteConfigValues = {
  ai_cloud_model: "gemini-3.5-flash-lite",
  ai_quick_task_mode: "prefer_on_device",
  ai_deep_task_mode: "prefer_in_cloud",
  ai_max_on_device_chars: 6000,
  cloud_requires_consent: true,
  // Heirloom Finder (Design V3.1 §8). Starting values; tune on real clips.
  pudavai_colour_tau: 14,
  pudavai_top_k: 5,
  pudavai_allow_cloud_words: false,
};

export interface RemoteConfigSnapshot {
  values: RemoteConfigValues;
  fetchedAt: number;
  source: "mock" | "remote" | "defaults";
}

export interface RemoteConfigService {
  fetchAndActivate(): Promise<RemoteConfigSnapshot>;
}

export const mockRemoteConfig: RemoteConfigService = {
  async fetchAndActivate() {
    await new Promise((r) => setTimeout(r, 120));
    return { values: { ...REMOTE_CONFIG_DEFAULTS }, fetchedAt: Date.now(), source: "mock" };
  },
};
