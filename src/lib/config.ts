/**
 * App-wide configuration. Every value is driven by a NEXT_PUBLIC_* env flag
 * with a safe default, so behaviour changes without editing code.
 *
 * NEXT_PUBLIC_APP_NAME            Title shown in the top bar / login     (default "Heirloom Finder")
 * NEXT_PUBLIC_DEFAULT_THEME       Palette a first-time visitor sees      (default "rose")
 *                                 One of rose | jade | indigo | terracotta | midnight |
 *                                 marigold | rani | vermillion | aubergine | peacock |
 *                                 parrot | bottlegreen | nilam.
 *                                 An unknown value falls back to rose; the visitor's own
 *                                 choice is remembered and wins over this.
 * NEXT_PUBLIC_THEMES              Comma-separated palettes the picker offers
 *                                 (default: all thirteen, in that order). The default theme is
 *                                 always included even if left out of the list.
 * NEXT_PUBLIC_AI_BACKEND          "firebase" | "mock"                    (default "firebase")
 *                                 "mock" is a deterministic test double with no network, used
 *                                 only by `npm run e2e` (playwright.config.ts sets it). The
 *                                 shipped app and the hosted build always run "firebase".
 * NEXT_PUBLIC_DEMO_CONTROLS       "true" | "false"                       (default "true")
 * NEXT_PUBLIC_MOCK_LOCAL_MS       mean on-device latency, test double    (default 150)
 * NEXT_PUBLIC_MOCK_CLOUD_MS       mean cloud latency, test double        (default 900)
 * NEXT_PUBLIC_MOCK_DOWNLOAD_MS    simulated Nano download duration       (default 6000)
 *
 * Heirloom Finder (Design V3.1 §8):
 * NEXT_PUBLIC_MAX_FRAMES_TO_NANO  frames sent per on-device call         (default 1)
 * NEXT_PUBLIC_CROP_MAX_PX         longest side of the cropped photo      (default 768)
 * NEXT_PUBLIC_FRAME_STEP_SEC      seconds between sampled video frames   (default 1)
 * NEXT_PUBLIC_PALETTE_CROP        centre fraction of a video frame measured for an
 *                                 entry's palette, 0-1                   (default 0.8)
 *                                 Lower crops the zari borders away; higher lets the
 *                                 background cloth into the palette. Measured in
 *                                 eval/results.md §2c.
 * NEXT_PUBLIC_TEST_MODE_MANDATE   always true in this build              (forced true)
 * NEXT_PUBLIC_MAX_VIDEO_MB        largest seller video sent inline       (default 18; Firebase's total request limit is 20 MB)
 *
 * Firebase (only read when NEXT_PUBLIC_AI_BACKEND=firebase):
 * NEXT_PUBLIC_FIREBASE_API_KEY, _AUTH_DOMAIN, _PROJECT_ID, _APP_ID, _STORAGE_BUCKET, _MESSAGING_SENDER_ID
 * NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY   App Check provider key
 * NEXT_PUBLIC_APPCHECK_DEBUG                  "true" to use an App Check debug token (accepted by the hackathon)
 *
 * Firestore run history (real backend only):
 * NEXT_PUBLIC_FIRESTORE_PERSISTENCE  "off" to use the memory cache instead of
 *                                    the offline (IndexedDB) cache           (default on)
 * NEXT_PUBLIC_FIRESTORE_MULTI_TAB    "true" to share the offline cache across
 *                                    tabs (persistentMultipleTabManager)     (default false)
 * NEXT_PUBLIC_RUNS_COLLECTION        collection under users/{uid}            (default "runs")
 * NEXT_PUBLIC_HISTORY_LIMIT          newest runs read back                   (default 50)
 * NEXT_PUBLIC_RUN_ACK_TIMEOUT_MS     how long a save waits for the server to
 *                                    acknowledge before it reports "queued"  (default 4000)
 * NEXT_PUBLIC_FIRESTORE_FORCE_LONG_POLLING
 *                                    "true" forces experimentalForceLongPolling.
 *                                    Last resort when WebChannel streaming is
 *                                    blocked (proxy, VPN, antivirus TLS
 *                                    inspection). Auto-detection is already on
 *                                    by default in the SDK, so only the forced
 *                                    variant is a real lever.               (default false)
 *
 * Remote Config (real backend only):
 * NEXT_PUBLIC_RC_MIN_FETCH_MS        minimumFetchIntervalMillis; 0 = always
 *                                    fetch, useful while tuning              (default 3600000)
 * NEXT_PUBLIC_RC_FETCH_TIMEOUT_MS    fetchTimeoutMillis                      (default 60000)
 */

function num(v: string | undefined, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Like num(), but 0 is a meaningful value (e.g. "fetch every time"). */
function numAllowingZero(v: string | undefined, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export type AIBackend = "mock" | "firebase";

export const appConfig = {
  appName: process.env.NEXT_PUBLIC_APP_NAME || "Heirloom Finder",
  backend: (process.env.NEXT_PUBLIC_AI_BACKEND === "mock" ? "mock" : "firebase") as AIBackend,
  demoControls: process.env.NEXT_PUBLIC_DEMO_CONTROLS !== "false",
  /**
   * Presentation only. Validated against the real theme list in src/lib/theme.ts,
   * which owns the ids; this module stays free of UI imports.
   */
  ui: {
    defaultTheme: process.env.NEXT_PUBLIC_DEFAULT_THEME || "rose",
    themes: (process.env.NEXT_PUBLIC_THEMES || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  },
  mock: {
    localLatencyMs: num(process.env.NEXT_PUBLIC_MOCK_LOCAL_MS, 150),
    cloudLatencyMs: num(process.env.NEXT_PUBLIC_MOCK_CLOUD_MS, 900),
    downloadMs: num(process.env.NEXT_PUBLIC_MOCK_DOWNLOAD_MS, 6000),
  },
  pudavai: {
    maxFramesToNano: Math.floor(num(process.env.NEXT_PUBLIC_MAX_FRAMES_TO_NANO, 1)),
    cropMaxPx: Math.floor(num(process.env.NEXT_PUBLIC_CROP_MAX_PX, 768)),
    frameStepSec: num(process.env.NEXT_PUBLIC_FRAME_STEP_SEC, 1),
    /** Clamped to (0, 1]: a fraction outside that cannot describe a crop. */
    paletteCropFraction: Math.min(1, num(process.env.NEXT_PUBLIC_PALETTE_CROP, 0.8)),
    /** Always true in this build: mandates are signed with throwaway test keys and nothing is charged. */
    testModeMandate: true,
    maxVideoBytes: Math.floor(num(process.env.NEXT_PUBLIC_MAX_VIDEO_MB, 18) * 1024 * 1024),
  },
  firebase: {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  },
  appCheck: {
    siteKey: process.env.NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY ?? "",
    debug: process.env.NEXT_PUBLIC_APPCHECK_DEBUG === "true",
  },
  firestore: {
    persistence: process.env.NEXT_PUBLIC_FIRESTORE_PERSISTENCE !== "off",
    multiTab: process.env.NEXT_PUBLIC_FIRESTORE_MULTI_TAB === "true",
    runsCollection: process.env.NEXT_PUBLIC_RUNS_COLLECTION || "runs",
    historyLimit: Math.floor(num(process.env.NEXT_PUBLIC_HISTORY_LIMIT, 50)),
    ackTimeoutMs: Math.floor(num(process.env.NEXT_PUBLIC_RUN_ACK_TIMEOUT_MS, 4000)),
    forceLongPolling: process.env.NEXT_PUBLIC_FIRESTORE_FORCE_LONG_POLLING === "true",
  },
  remoteConfig: {
    minimumFetchIntervalMs: Math.floor(numAllowingZero(process.env.NEXT_PUBLIC_RC_MIN_FETCH_MS, 3_600_000)),
    fetchTimeoutMs: Math.floor(num(process.env.NEXT_PUBLIC_RC_FETCH_TIMEOUT_MS, 60_000)),
  },
} as const;
