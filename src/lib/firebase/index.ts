/**
 * Service locator. UI components import from here only, never from the
 * individual implementations, so the backend can be swapped by config.
 */
import { appConfig } from "@/lib/config";
import { createMockAI, type AIService } from "./ai";
import { createFirebaseAI } from "./ai.firebase";
import { mockAuth, type AuthService } from "./auth";
import { mockOrderStore, mockRunStore, type OrderStore, type RunStore } from "./firestore";
import { mockRemoteConfig, type RemoteConfigService } from "./remoteConfig";

export interface Services {
  ai: AIService;
  auth: AuthService;
  runs: RunStore;
  orders: OrderStore;
  remoteConfig: RemoteConfigService;
}

let services: Services | null = null;

export function getServices(): Services {
  services ??= {
    ai: appConfig.backend === "firebase" ? createFirebaseAI() : createMockAI(),
    // Placeholders until real adapters land (see each file's header for the swap).
    auth: mockAuth,
    runs: mockRunStore,
    orders: mockOrderStore,
    remoteConfig: mockRemoteConfig,
  };
  return services;
}

export { decideRoute, SDK_MODE_LABEL, CONSENT_LABEL } from "./router";
