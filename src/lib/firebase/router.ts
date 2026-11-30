/**
 * Smart Router — pure, side-effect free.
 *
 * Mirrors what Firebase AI Logic hybrid inference (web) will do for a given
 * InferenceMode, so the UI can explain the decision *before* the call:
 *   PREFER_ON_DEVICE  on-device if available, else cloud
 *   ONLY_ON_DEVICE    on-device, else throw (waits if a download is in progress)
 *   PREFER_IN_CLOUD   cloud if available, else on-device
 *   ONLY_IN_CLOUD     cloud, else throw
 * Source: firebase.google.com/docs/ai-logic/hybrid/web/configuration-options
 *
 * The SDK makes the final choice at runtime; the real adapter reports the
 * actual `inferenceSource` back, and the UI shows that value on the result.
 *
 * Cloud permission (HybridCart AI): when RC cloud_requires_consent is true and
 * the shopper's consent is "none", every request is pinned to ONLY_ON_DEVICE.
 * PREFER_ON_DEVICE is not safe here because the SDK silently falls back to the
 * cloud. If only the cloud could serve the request, the run is blocked with
 * "needs_permission" so the UI can ask first.
 *
 * Data class (Heirloom Finder, Design V3.1 §7) is applied BEFORE toggle and consent:
 *   private_image  → ONLY_ON_DEVICE always. Consent "Always" + a prefer-mode can no
 *                    longer upload her photo; with no local model the run is blocked
 *                    (never "needs_permission", which would offer the cloud).
 *   public_video   → ONLY_IN_CLOUD always (the device model cannot read video).
 *   private_words  → ONLY_ON_DEVICE unless RC pudavai_allow_cloud_words is true; then
 *                    the shell's consent behaviour (and the store redacts the text).
 */
import type {
  CloudConsent,
  DataClass,
  ModeToggle,
  RouteDecision,
  RouteInput,
  RouteStep,
  SdkInferenceMode,
} from "@/lib/hybrid/types";

export const SDK_MODE_LABEL: Record<SdkInferenceMode, string> = {
  prefer_on_device: "PREFER_ON_DEVICE",
  only_on_device: "ONLY_ON_DEVICE",
  prefer_in_cloud: "PREFER_IN_CLOUD",
  only_in_cloud: "ONLY_IN_CLOUD",
};

export const CONSENT_LABEL: Record<CloudConsent, string> = {
  none: "Off",
  once: "This request",
  always: "Always",
};

export const DATA_CLASS_LABEL: Record<DataClass, string> = {
  private_image: "Private image",
  private_words: "Private words",
  public_video: "Public video",
  general: "General",
};

const NANO_LABEL = {
  ready: "Ready",
  downloadable: "Not downloaded",
  downloading: "Downloading",
  unavailable: "Unavailable on this device",
} as const;

/** Step 1a — map UI toggle + task type (+ Remote Config) to the mode the task would like. */
export function preferredSdkMode(input: RouteInput): { mode: SdkInferenceMode; why: string } {
  const { toggle, taskType, rc, inputChars } = input;
  if (toggle === "local") return { mode: "only_on_device", why: "Local forced by user" };
  if (toggle === "cloud") return { mode: "only_in_cloud", why: "Cloud requested" };

  if (taskType === "deep") {
    return { mode: rc.ai_deep_task_mode, why: "Deep/Complex task → Remote Config ai_deep_task_mode" };
  }
  if (inputChars > rc.ai_max_on_device_chars) {
    return {
      mode: "prefer_in_cloud",
      why: `Input over ${rc.ai_max_on_device_chars.toLocaleString()} chars (on-device context limit)`,
    };
  }
  return { mode: rc.ai_quick_task_mode, why: "Quick/Private task → Remote Config ai_quick_task_mode" };
}

/** True when this mode may send the prompt to the cloud. */
export function modeCanUseCloud(mode: SdkInferenceMode): boolean {
  return mode !== "only_on_device";
}

/** True when the shopper has not given cloud permission and RC requires it. */
export function cloudLocked(input: RouteInput): boolean {
  return input.rc.cloud_requires_consent && input.cloudConsent === "none";
}

/**
 * Heirloom rule 1 (+ rule 3 when RC forbids cloud words): this data may only ever
 * reach a model created with ONLY_ON_DEVICE — whatever the toggle, task type or consent.
 */
export function deviceOnlyClass(input: RouteInput): boolean {
  return (
    input.dataClass === "private_image" ||
    (input.dataClass === "private_words" && !input.rc.pudavai_allow_cloud_words)
  );
}

/** True when the data class alone fixes the SDK mode (toggle and consent do not apply). */
export function classFixesMode(input: RouteInput): boolean {
  return deviceOnlyClass(input) || input.dataClass === "public_video";
}

/** Step 1b — apply data class, then cloud permission. Without consent nothing private may reach the cloud. */
export function resolveSdkMode(input: RouteInput): {
  mode: SdkInferenceMode;
  why: string;
  /** The mode the task wanted before permission was applied. */
  wanted: SdkInferenceMode;
} {
  if (deviceOnlyClass(input)) {
    const why =
      input.dataClass === "private_image"
        ? "Private image → always ONLY_ON_DEVICE (consent cannot change it)"
        : "Private words → ONLY_ON_DEVICE (Remote Config pudavai_allow_cloud_words is off)";
    return { mode: "only_on_device", wanted: "only_on_device", why };
  }
  if (input.dataClass === "public_video") {
    return {
      mode: "only_in_cloud",
      wanted: "only_in_cloud",
      why: "Public seller video → ONLY_IN_CLOUD (the device model cannot read video)",
    };
  }
  const pref = preferredSdkMode(input);
  if (cloudLocked(input) && modeCanUseCloud(pref.mode)) {
    return {
      mode: "only_on_device",
      wanted: pref.mode,
      why: `${pref.why}; cloud permission is off, so pinned to ONLY_ON_DEVICE`,
    };
  }
  return { ...pref, wanted: pref.mode };
}

/** Step 2 — given the SDK mode and runtime capability, predict where it runs. */
export function decideRoute(input: RouteInput): RouteDecision {
  const { mode, why, wanted } = resolveSdkMode(input);
  const { nano, online, taskType, toggle, cloudConsent, rc } = input;
  const nanoReady = nano === "ready";
  const fixed = classFixesMode(input);
  const privateOnly = deviceOnlyClass(input);
  const isPublicVideo = input.dataClass === "public_video";
  // Consent only gates requests whose route the data class does not already fix.
  const locked = cloudLocked(input) && !fixed;
  /** Cloud was wanted but permission is off. */
  const pinned = locked && modeCanUseCloud(wanted);

  const steps: RouteStep[] = [
    ...(input.dataClass && input.dataClass !== "general"
      ? [
          {
            label: "Data class",
            value: DATA_CLASS_LABEL[input.dataClass],
            state: (privateOnly ? "pass" : "info") as RouteStep["state"],
          },
        ]
      : [
          {
            label: "Task type",
            value: taskType === "quick" ? "Quick / Private" : "Deep / Complex",
            state: "info" as const,
          },
          { label: "UI mode", value: toggle[0].toUpperCase() + toggle.slice(1), state: "info" as const },
        ]),
    {
      label: "Cloud permission",
      value: privateOnly
        ? "Not used — this data never leaves"
        : isPublicVideo
          ? "Not needed — public seller video"
          : rc.cloud_requires_consent
            ? CONSENT_LABEL[cloudConsent]
            : "Not required (Remote Config)",
      state: fixed || !rc.cloud_requires_consent || cloudConsent !== "none" ? "pass" : pinned ? "warn" : "info",
    },
    { label: "SDK mode", value: SDK_MODE_LABEL[mode], state: "info" },
    {
      label: "Gemini Nano",
      value: NANO_LABEL[nano],
      state: nanoReady ? "pass" : nano === "downloading" ? "warn" : "fail",
    },
    { label: "Network", value: online ? "Online" : "Offline", state: online ? "pass" : "fail" },
  ];

  const ok = (
    source: "on_device" | "in_cloud",
    summary: string,
    extra: Partial<RouteDecision> = {},
  ): RouteDecision => ({
    sdkMode: mode,
    source,
    isFallback: false,
    waitsForDownload: false,
    summary: `${why}. ${summary}`,
    steps: [
      ...steps,
      { label: "Runs on", value: source === "on_device" ? "On-device" : "Cloud", state: "pass" },
    ],
    ...extra,
  });

  const blocked = (
    code: NonNullable<RouteDecision["error"]>["code"],
    message: string,
    suggestion?: ModeToggle,
  ): RouteDecision => ({
    sdkMode: mode,
    source: null,
    isFallback: false,
    waitsForDownload: false,
    summary: `${why}. ${message}`,
    steps: [...steps, { label: "Runs on", value: "Blocked", state: "fail" }],
    error: { code, message, suggestion },
  });

  switch (mode) {
    case "only_in_cloud":
      // Unreachable while locked (resolveSdkMode pins it), kept for safety.
      if (locked) return blocked("needs_permission", "This needs the cloud. Allow cloud for this request to continue.");
      return online
        ? ok("in_cloud", "Request goes to Firebase AI Logic with App Check.")
        : blocked(
            "cloud_offline",
            isPublicVideo
              ? "Indexing needs a connection. The existing index keeps working offline."
              : "Cloud is unreachable while offline.",
            nanoReady && !isPublicVideo ? "auto" : undefined,
          );

    case "only_on_device": {
      // Cloud wanted, but the shopper hasn't allowed it and the device can't serve it.
      const cloudOnlyForced = pinned && wanted === "only_in_cloud";
      if (cloudOnlyForced && online)
        return blocked("needs_permission", "This step runs in the cloud. Allow cloud for this request to continue.");
      if (nanoReady) return ok("on_device", "Gemini Nano is ready; prompt stays on this device.");
      if (nano === "downloading")
        return ok("on_device", "The SDK waits for the model download to finish.", { waitsForDownload: true });
      if (pinned && online)
        return blocked(
          "needs_permission",
          "Gemini Nano isn't ready on this device. Allow cloud for this request, or download the model.",
        );
      if (nano === "downloadable")
        return blocked(
          "nano_not_downloaded",
          "Gemini Nano isn't downloaded yet. Start the download from the Inspector.",
          online && !locked && !privateOnly ? "auto" : undefined,
        );
      return blocked(
        "nano_unavailable",
        "Gemini Nano is unavailable on this device.",
        online && toggle === "local" && !privateOnly ? "auto" : undefined,
      );
    }

    case "prefer_on_device":
      if (nanoReady) return ok("on_device", "Gemini Nano is ready; prompt stays on this device.");
      if (online)
        return ok("in_cloud", "Gemini Nano not ready, so the SDK falls back to the cloud.", {
          isFallback: true,
        });
      return blocked("no_engine", "Offline and Gemini Nano isn't ready. No engine can run this.");

    case "prefer_in_cloud":
      if (online) return ok("in_cloud", "Cloud model handles complex work.");
      if (nanoReady)
        return ok("on_device", "Offline, so the SDK falls back to Gemini Nano.", { isFallback: true });
      return blocked("no_engine", "Offline and Gemini Nano isn't ready. No engine can run this.");
  }
}
