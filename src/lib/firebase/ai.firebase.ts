/**
 * REAL Firebase AI Logic adapter (web, hybrid inference).
 *
 * Verified against firebase@13.4.0 type definitions and its ChromeAdapter source:
 *   getAI(app, { backend: new GoogleAIBackend() })
 *   getGenerativeModel(ai, { mode: InferenceMode.*, inCloudParams, onDeviceParams })
 *   model.initializeDeviceModel(onDownloadProgress)   // must follow a user gesture
 *   result.response.inferenceSource                   // "on_device" | "in_cloud"
 *   onDeviceParams.promptOptions.responseConstraint   // JSON schema for Chrome's Prompt API
 *   inCloudParams.generationConfig.responseSchema     // + responseMimeType "application/json"
 *   generateContent([{ text }, { inlineData: { mimeType, data } }])
 * On-device accepts image/jpeg and image/png only (ChromeAdapter SUPPORTED_MIME_TYPES);
 * video is cloud-only. Firebase's total request size limit is 20 MB
 * (firebase.google.com/docs/ai-logic/input-file-requirements).
 * Requirements (firebase.google.com/docs/ai-logic/hybrid/web/get-started):
 *   desktop Chrome 139+, flag chrome://flags/#prompt-api-for-gemini-nano-multimodal-input enabled.
 * App Check is required for Firebase AI Logic; debug tokens are accepted by the hackathon.
 * App Check is only initialised when a reCAPTCHA Enterprise site key is set, even in debug mode.
 *
 * Firebase modules are imported dynamically so the mock build never loads them.
 */
import type { FirebaseApp } from "firebase/app";
import type { GenerativeModel, InferenceMode as InferenceModeT, ModelParams, OnDeviceParams, Part, SchemaRequest } from "firebase/ai";
import type { AppCheck } from "firebase/app-check";
import { appConfig } from "@/lib/config";
import type { AppCheckStatus, NanoStatus, SchemaId, SdkInferenceMode } from "@/lib/hybrid/types";
import { AIRouteError, ON_DEVICE_MODEL_LABEL, bytesOutFor, type AIService } from "./ai";
import { WISH_DEVICE_SCHEMA, WISH_SCHEMA, type SchemaNode } from "@/lib/pudavai/wish-schema";
import { INDEX_DEVICE_SCHEMA, INDEX_SCHEMA } from "@/lib/pudavai/index-schema";
import { toSdkParts } from "@/lib/pudavai/gate";

/** Same create options as the SDK's defaults, made explicit: English text + image in, English text out. */
const DEVICE_CREATE_OPTIONS = {
  expectedInputs: [{ type: "text" as const, languages: ["en"] }, { type: "image" as const }],
  expectedOutputs: [{ type: "text" as const, languages: ["en"] }],
};

const SCHEMAS: Record<SchemaId, { device: SchemaNode; cloud: SchemaNode }> = {
  wish: { device: WISH_DEVICE_SCHEMA, cloud: WISH_SCHEMA },
  index: { device: INDEX_DEVICE_SCHEMA, cloud: INDEX_SCHEMA },
};

let appPromise: Promise<{ app: FirebaseApp; appCheck: AppCheck | null }> | null = null;

function initFirebase() {
  appPromise ??= (async () => {
    const { initializeApp, getApps } = await import("firebase/app");
    const app = getApps()[0] ?? initializeApp(appConfig.firebase);
    let appCheck: AppCheck | null = null;
    if (appConfig.appCheck.siteKey) {
      if (appConfig.appCheck.debug) {
        // Prints a debug token in the console; register it in Firebase console → App Check.
        (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      }
      const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import("firebase/app-check");
      appCheck = initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(appConfig.appCheck.siteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } else {
      console.warn("[Pudavai] NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY is empty: App Check is not initialised, so cloud calls will be rejected once App Check is enforced.");
    }
    return { app, appCheck };
  })();
  return appPromise;
}

/** One model per (mode, cloud model, schema): configuration is fixed per model object. */
const models = new Map<string, Promise<GenerativeModel>>();

function getModel(mode: SdkInferenceMode, cloudModel: string, schemaId?: SchemaId) {
  const key = `${mode}|${cloudModel}|${schemaId ?? "text"}`;
  if (!models.has(key)) {
    models.set(
      key,
      (async () => {
        const { app } = await initFirebase();
        const { getAI, getGenerativeModel, GoogleAIBackend } = await import("firebase/ai");
        const ai = getAI(app, { backend: new GoogleAIBackend() });
        const schema = schemaId ? SCHEMAS[schemaId] : undefined;
        const inCloudParams: ModelParams = schema
          ? {
              model: cloudModel,
              generationConfig: { responseMimeType: "application/json", responseSchema: schema.cloud as SchemaRequest },
            }
          : { model: cloudModel };
        const onDeviceParams: OnDeviceParams = {
          createOptions: { ...DEVICE_CREATE_OPTIONS },
          ...(schema ? { promptOptions: { responseConstraint: schema.device } } : {}),
        };
        return getGenerativeModel(ai, { mode: mode as InferenceModeT, inCloudParams, onDeviceParams });
      })(),
    );
  }
  return models.get(key)!;
}

type LanguageModelGlobal = { availability(options?: object): Promise<string> };

export function createFirebaseAI(): AIService {
  return {
    kind: "firebase",
    async checkNano(): Promise<NanoStatus> {
      const lm = (globalThis as unknown as { LanguageModel?: LanguageModelGlobal }).LanguageModel;
      if (!lm) return "unavailable";
      try {
        // Ask with the inputs the wish model uses (text + image), so "ready" means image-capable.
        const a = await lm.availability(DEVICE_CREATE_OPTIONS);
        if (a === "available") return "ready";
        if (a === "downloading") return "downloading";
        if (a === "downloadable") return "downloadable";
        return "unavailable";
      } catch {
        return "unavailable";
      }
    },
    async initializeDeviceModel(onProgress) {
      const model = await getModel("only_on_device", "gemini-3.5-flash-lite", "wish");
      await model.initializeDeviceModel(onProgress);
    },
    async appCheckStatus(): Promise<AppCheckStatus> {
      const { appCheck } = await initFirebase();
      if (!appCheck) return "not_configured";
      try {
        const { getToken } = await import("firebase/app-check");
        await getToken(appCheck);
        return "verified";
      } catch {
        return "failed";
      }
    },
    async generate(req) {
      const { prompt, systemInstruction, decision, cloudModel, parts, schemaId } = req;
      if (!decision.source && decision.error?.code === "cloud_offline") {
        // Pre-empt a guaranteed network failure with a clean message.
        throw new AIRouteError(decision.error.message, decision.error.code);
      }
      const model = await getModel(decision.sdkMode, cloudModel, schemaId);
      const t0 = performance.now();
      try {
        // firebase@13 Parts carry a client-side `type` tag; the SDK strips it before sending
        // (stripPartType), so the wire body is exactly toSdkParts(parts), which bytesOut counts.
        const sdkParts: Part[] = toSdkParts(parts ?? []).map((p) =>
          "text" in p ? { type: "text" as const, ...p } : { type: "inlineData" as const, ...p },
        );
        const result = parts?.length
          ? await model.generateContent(sdkParts)
          : await model.generateContent(`${systemInstruction}\n\n${prompt}`);
        const source = result.response.inferenceSource ?? (decision.source ?? "in_cloud");
        return {
          text: result.response.text(),
          source,
          model: source === "on_device" ? ON_DEVICE_MODEL_LABEL : cloudModel,
          latencyMs: Math.round(performance.now() - t0),
          sdkMode: decision.sdkMode,
          // The SDK reports where it ran; it is a fallback if that differs from the mode's preference.
          isFallback:
            (decision.sdkMode === "prefer_on_device" && source === "in_cloud") ||
            (decision.sdkMode === "prefer_in_cloud" && source === "on_device"),
          mock: false,
          bytesOut: bytesOutFor(source, req),
        };
      } catch (e) {
        throw new AIRouteError(e instanceof Error ? e.message : String(e), "sdk_error");
      }
    },
  };
}
