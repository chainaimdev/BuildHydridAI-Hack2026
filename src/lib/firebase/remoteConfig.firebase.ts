/**
 * REAL Remote Config adapter (firebase/remote-config).
 *
 * defaultConfig is REMOTE_CONFIG_DEFAULTS, so the app behaves identically when
 * a fetch fails, the device is offline, or a parameter has not been published.
 * The 8 parameters published in the console must use exactly these keys.
 *
 * Privacy-critical flags (cloud_requires_consent, pudavai_allow_cloud_words)
 * are read strictly: only a value actually published in Remote Config
 * (getSource() === "remote") may change them. A missing, empty or malformed
 * value falls back to the compiled-in default rather than being coerced by
 * asBoolean(), which maps "" to false and would silently weaken CLAUDE.md
 * rules 1 and 3.
 *
 * Verified against the installed @firebase/remote-config
 * (dist/remote-config-public.d.ts): getRemoteConfig(app?, options?),
 * fetchAndActivate(rc), getValue(rc, key) -> Value with
 * asString/asNumber/asBoolean/getSource, rc.settings
 * (minimumFetchIntervalMillis, fetchTimeoutMillis), rc.defaultConfig,
 * rc.fetchTimeMillis, ValueSource = 'static' | 'default' | 'remote'.
 */
import type { RemoteConfig, Value } from "firebase/remote-config";
import type { RemoteConfigValues, SdkInferenceMode } from "@/lib/hybrid/types";
import { appConfig } from "@/lib/config";
import {
  REMOTE_CONFIG_DEFAULTS,
  type RemoteConfigService,
  type RemoteConfigSnapshot,
} from "./remoteConfig";
import { getFirebaseRuntime } from "./app";

let rcPromise: Promise<RemoteConfig> | null = null;

function getRc(): Promise<RemoteConfig> {
  rcPromise ??= (async () => {
    const { app } = await getFirebaseRuntime();
    const { getRemoteConfig } = await import("firebase/remote-config");
    const rc = getRemoteConfig(app);
    rc.settings.minimumFetchIntervalMillis = appConfig.remoteConfig.minimumFetchIntervalMs;
    rc.settings.fetchTimeoutMillis = appConfig.remoteConfig.fetchTimeoutMs;
    rc.defaultConfig = { ...REMOTE_CONFIG_DEFAULTS };
    return rc;
  })().catch((e) => {
    rcPromise = null;
    throw e;
  });
  return rcPromise;
}

const MODES: readonly string[] = ["prefer_on_device", "only_on_device", "prefer_in_cloud", "only_in_cloud"];

/** Accept a mode only if it is one of the four the router understands. */
function asMode(v: Value, fallback: SdkInferenceMode): SdkInferenceMode {
  const s = v.asString();
  return MODES.includes(s) ? (s as SdkInferenceMode) : fallback;
}

function asPositiveNumber(v: Value, fallback: number): number {
  const n = v.asNumber();
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Privacy-critical: only a published remote value may change the default. */
function asStrictBoolean(v: Value, fallback: boolean): boolean {
  return v.getSource() === "remote" ? v.asBoolean() : fallback;
}

export const firebaseRemoteConfig: RemoteConfigService = {
  async fetchAndActivate(): Promise<RemoteConfigSnapshot> {
    const rc = await getRc();
    const { fetchAndActivate: fetchActivate, getValue } = await import("firebase/remote-config");

    let fetched = false;
    try {
      await fetchActivate(rc);
      fetched = true;
    } catch (e) {
      console.warn("[Heirloom] Remote Config fetch failed; using defaults:", e);
    }

    const v = (key: keyof RemoteConfigValues) => getValue(rc, key);
    const d = REMOTE_CONFIG_DEFAULTS;

    const values: RemoteConfigValues = {
      ai_cloud_model: v("ai_cloud_model").asString() || d.ai_cloud_model,
      ai_quick_task_mode: asMode(v("ai_quick_task_mode"), d.ai_quick_task_mode),
      ai_deep_task_mode: asMode(v("ai_deep_task_mode"), d.ai_deep_task_mode),
      ai_max_on_device_chars: asPositiveNumber(v("ai_max_on_device_chars"), d.ai_max_on_device_chars),
      cloud_requires_consent: asStrictBoolean(v("cloud_requires_consent"), d.cloud_requires_consent),
      pudavai_colour_tau: asPositiveNumber(v("pudavai_colour_tau"), d.pudavai_colour_tau),
      pudavai_top_k: asPositiveNumber(v("pudavai_top_k"), d.pudavai_top_k),
      pudavai_allow_cloud_words: asStrictBoolean(v("pudavai_allow_cloud_words"), d.pudavai_allow_cloud_words),
    };

    // "remote" only if at least one value actually came from the console.
    const anyRemote = (Object.keys(d) as (keyof RemoteConfigValues)[]).some(
      (k) => v(k).getSource() === "remote",
    );

    return {
      values,
      fetchedAt: rc.fetchTimeMillis > 0 ? rc.fetchTimeMillis : Date.now(),
      source: fetched && anyRemote ? "remote" : "defaults",
    };
  },
};
