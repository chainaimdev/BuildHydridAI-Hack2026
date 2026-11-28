/**
 * App-wide configuration. Every value is driven by a NEXT_PUBLIC_* env flag
 * with a safe default, so behaviour changes without editing code.
 *
 * NEXT_PUBLIC_APP_NAME            Title shown in the top bar / login     (default "Pudavai Match")
 * NEXT_PUBLIC_AI_BACKEND          "mock" | "firebase"                    (default "mock")
 * NEXT_PUBLIC_DEMO_CONTROLS       "true" | "false"                       (default "true")
 * NEXT_PUBLIC_MOCK_LOCAL_MS       mean on-device latency in mock mode    (default 150)
 * NEXT_PUBLIC_MOCK_CLOUD_MS       mean cloud latency in mock mode        (default 900)
 * NEXT_PUBLIC_MOCK_DOWNLOAD_MS    simulated Nano download duration       (default 6000)
 *
 * Pudavai Match (Design V3.1 §8):
 * NEXT_PUBLIC_MAX_FRAMES_TO_NANO  frames sent per on-device call         (default 1)
 * NEXT_PUBLIC_CROP_MAX_PX         longest side of the cropped photo      (default 768)
 * NEXT_PUBLIC_FRAME_STEP_SEC      seconds between sampled video frames   (default 1)
 * NEXT_PUBLIC_TEST_MODE_MANDATE   always true in this build              (forced true)
 * NEXT_PUBLIC_MAX_VIDEO_MB        largest seller video sent inline       (default 18; Firebase's total request limit is 20 MB)
 *
 * Firebase (only read when NEXT_PUBLIC_AI_BACKEND=firebase):
 * NEXT_PUBLIC_FIREBASE_API_KEY, _AUTH_DOMAIN, _PROJECT_ID, _APP_ID, _STORAGE_BUCKET, _MESSAGING_SENDER_ID
 * NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY   App Check provider key
 * NEXT_PUBLIC_APPCHECK_DEBUG                  "true" to use an App Check debug token (accepted by the hackathon)
 */

function num(v: string | undefined, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export type AIBackend = "mock" | "firebase";

export const appConfig = {
  appName: process.env.NEXT_PUBLIC_APP_NAME || "Pudavai Match",
  backend: (process.env.NEXT_PUBLIC_AI_BACKEND === "firebase" ? "firebase" : "mock") as AIBackend,
  demoControls: process.env.NEXT_PUBLIC_DEMO_CONTROLS !== "false",
  mock: {
    localLatencyMs: num(process.env.NEXT_PUBLIC_MOCK_LOCAL_MS, 150),
    cloudLatencyMs: num(process.env.NEXT_PUBLIC_MOCK_CLOUD_MS, 900),
    downloadMs: num(process.env.NEXT_PUBLIC_MOCK_DOWNLOAD_MS, 6000),
  },
  pudavai: {
    maxFramesToNano: Math.floor(num(process.env.NEXT_PUBLIC_MAX_FRAMES_TO_NANO, 1)),
    cropMaxPx: Math.floor(num(process.env.NEXT_PUBLIC_CROP_MAX_PX, 768)),
    frameStepSec: num(process.env.NEXT_PUBLIC_FRAME_STEP_SEC, 1),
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
} as const;
