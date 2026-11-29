/**
 * Service locator. UI components import from here only, never from the
 * individual implementations, so the backend is chosen in one place.
 *
 * NEXT_PUBLIC_AI_BACKEND=firebase selects the real adapters for AI, Auth,
 * run history and Remote Config. The order of the first SDK call does not
 * matter: every real adapter awaits getFirebaseRuntime() (./app), which
 * initialises the FirebaseApp and App Check before any request goes out.
 */
import { appConfig } from "@/lib/config";
import { createMockAI, type AIService } from "./ai";
import { createFirebaseAI } from "./ai.firebase";
import { mockAuth, type AuthService } from "./auth";
import { firebaseAuth } from "./auth.firebase";
import { mockRunStore, type RunStore } from "./firestore";
import { firebaseRunStore } from "./firestore.firebase";
import { mockRemoteConfig, type RemoteConfigService } from "./remoteConfig";
import { firebaseRemoteConfig } from "./remoteConfig.firebase";

export interface Services {
  ai: AIService;
  auth: AuthService;
  runs: RunStore;
  remoteConfig: RemoteConfigService;
}

let services: Services | null = null;

function buildServices(): Services {
  if (appConfig.backend === "firebase") {
    return {
      ai: createFirebaseAI(),
      auth: firebaseAuth,
      runs: firebaseRunStore,
      remoteConfig: firebaseRemoteConfig,
    };
  }
  return {
    ai: createMockAI(),
    auth: mockAuth,
    runs: mockRunStore,
    remoteConfig: mockRemoteConfig,
  };
}

export function getServices(): Services {
  services ??= buildServices();
  return services;
}

export { decideRoute, SDK_MODE_LABEL, CONSENT_LABEL } from "./router";
