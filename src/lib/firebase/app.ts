/**
 * Shared FirebaseApp + App Check for every real adapter (AI, Auth, Firestore,
 * Remote Config).
 *
 * Why this file exists instead of each adapter calling initializeApp itself:
 *  1. One FirebaseApp per page, whichever service is touched first.
 *  2. App Check must be initialised BEFORE the first request of any service.
 *     A request issued before initializeAppCheck() carries no App Check token
 *     and is rejected the moment enforcement is switched on (Firebase AI Logic
 *     today; Firestore once App Check enforcement is enabled for it).
 *
 * Firebase modules are imported dynamically so a mock build never loads them.
 */
import type { FirebaseApp } from "firebase/app";
import type { AppCheck } from "firebase/app-check";
import { appConfig } from "@/lib/config";

export interface FirebaseRuntime {
  app: FirebaseApp;
  /** null when no reCAPTCHA Enterprise site key is configured. */
  appCheck: AppCheck | null;
}

/** Web config values the app cannot start without, with the env var that sets each. */
const REQUIRED_CONFIG = [
  { key: "apiKey", env: "NEXT_PUBLIC_FIREBASE_API_KEY" },
  { key: "authDomain", env: "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN" },
  { key: "projectId", env: "NEXT_PUBLIC_FIREBASE_PROJECT_ID" },
  { key: "appId", env: "NEXT_PUBLIC_FIREBASE_APP_ID" },
] as const satisfies readonly { key: keyof typeof appConfig.firebase; env: string }[];

/** Names of required env vars that are empty. An empty array means the config is usable. */
export function missingFirebaseConfig(): string[] {
  return REQUIRED_CONFIG.filter(({ key }) => !appConfig.firebase[key]).map(({ env }) => env);
}

/** Thrown instead of letting the SDK fail with an opaque message later. */
export class FirebaseConfigError extends Error {
  readonly code = "firebase_config_missing";
  readonly missing: string[];
  constructor(missing: string[]) {
    super(
      `Firebase is not configured: ${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} empty. ` +
        "Set them in .env.local and restart the dev server.",
    );
    this.name = "FirebaseConfigError";
    this.missing = missing;
  }
}

let runtime: Promise<FirebaseRuntime> | null = null;

export function getFirebaseRuntime(): Promise<FirebaseRuntime> {
  runtime ??= (async () => {
    const missing = missingFirebaseConfig();
    if (missing.length) throw new FirebaseConfigError(missing);

    const { initializeApp, getApps } = await import("firebase/app");
    const app = getApps()[0] ?? initializeApp(appConfig.firebase);

    let appCheck: AppCheck | null = null;
    if (appConfig.appCheck.siteKey) {
      if (appConfig.appCheck.debug) {
        // Prints a debug token in the browser console; register it in the
        // Firebase console under App Check. Never commit a debug token.
        (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      }
      const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import("firebase/app-check");
      appCheck = initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(appConfig.appCheck.siteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } else {
      console.warn(
        "[Heirloom] NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY is empty: App Check is not initialised, " +
          "so requests will be rejected once App Check is enforced.",
      );
    }
    return { app, appCheck };
  })().catch((e) => {
    // Do not cache a failure: let the next call retry (config fixed, network back).
    runtime = null;
    throw e;
  });
  return runtime;
}
