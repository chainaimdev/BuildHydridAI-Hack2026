/**
 * AI service — the only thing the UI calls to run a prompt.
 *
 * Two implementations behind one interface, chosen by NEXT_PUBLIC_AI_BACKEND:
 *   "mock"      (this file)        simulated latency/source, no network, labelled as mock in the UI
 *   "firebase"  (ai.firebase.ts)   real Firebase AI Logic hybrid inference + App Check
 */
import type {
  AppCheckStatus,
  ContentPart,
  NanoStatus,
  RouteDecision,
  RunResult,
  SchemaId,
} from "@/lib/hybrid/types";
import { appConfig } from "@/lib/config";
import { requestBytes } from "@/lib/pudavai/gate";

export interface GenerateRequest {
  /** Text prompt (used when `parts` is absent; with parts it is the joined text, for logs). */
  prompt: string;
  systemInstruction: string;
  decision: RouteDecision;
  cloudModel: string;
  /**
   * Multimodal content (text, inline JPEG/PNG image, inline MP4 video). When present it is sent
   * as-is and `prompt`/`systemInstruction` are not added (the instruction is the first text part).
   */
  parts?: ContentPart[];
  /** Output schema set on the model: responseConstraint on device, responseSchema in the cloud. */
  schemaId?: SchemaId;
  /** Mock only: deterministic text for the active module. */
  mockText?: string;
}

/**
 * Bytes that left the device: 0 when the SDK reports on_device (no network), otherwise
 * the size of the request contents (see gate.requestBytes).
 */
export function bytesOutFor(source: RunResult["source"], req: Pick<GenerateRequest, "parts" | "prompt" | "systemInstruction">): number {
  if (source === "on_device") return 0;
  const parts: ContentPart[] = req.parts ?? [{ kind: "text", text: `${req.systemInstruction}\n\n${req.prompt}` }];
  return requestBytes(parts);
}

/** Fixed outputs for the mock backend, one per schema. Valid against the schemas; labelled "Mock output" in the UI. */
export const MOCK_SCHEMA_OUTPUT: Record<SchemaId, string> = {
  wish: JSON.stringify({
    colours: [
      { role: "body", name: "maroon" },
      { role: "border", name: "gold" },
    ],
    fabric: "silk",
    borderType: "zari",
    motifs: ["mango"],
    zari: "yes",
    occasion: "wedding",
  }),
  index: JSON.stringify({
    items: [
      {
        startSec: 0,
        endSec: 2,
        bestSec: 1,
        colours: [{ role: "body", name: "maroon" }],
        fabric: "silk",
        borderType: "zari",
        motifs: ["mango"],
        zari: "yes",
      },
    ],
  }),
};

export interface AIService {
  readonly kind: "mock" | "firebase";
  /** Chrome built-in model readiness (LanguageModel.availability()). */
  checkNano(): Promise<NanoStatus>;
  /** Must be called from a user gesture. Reports 0..1 progress. */
  initializeDeviceModel(onProgress: (p: number) => void): Promise<void>;
  appCheckStatus(): Promise<AppCheckStatus>;
  generate(req: GenerateRequest): Promise<RunResult>;
}

export const ON_DEVICE_MODEL_LABEL = "Gemini Nano 4";

export class AIRouteError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jitter = (mean: number) => Math.round(mean * (0.8 + Math.random() * 0.4));

export function createMockAI(): AIService {
  return {
    kind: "mock",
    async checkNano() {
      return "ready";
    },
    async initializeDeviceModel(onProgress) {
      const steps = 40;
      for (let i = 1; i <= steps; i++) {
        await sleep(appConfig.mock.downloadMs / steps);
        onProgress(i / steps);
      }
    },
    async appCheckStatus() {
      await sleep(200);
      return "verified";
    },
    async generate(req) {
      const { decision, cloudModel, mockText, prompt, schemaId } = req;
      if (!decision.source) {
        throw new AIRouteError(decision.error?.message ?? "No engine available", decision.error?.code ?? "no_engine");
      }
      const t0 = performance.now();
      const onDevice = decision.source === "on_device";
      await sleep(jitter(onDevice ? appConfig.mock.localLatencyMs : appConfig.mock.cloudLatencyMs));
      return {
        text: schemaId ? MOCK_SCHEMA_OUTPUT[schemaId] : (mockText ?? `Mock response for:\n${prompt.slice(0, 200)}`),
        source: decision.source,
        model: onDevice ? ON_DEVICE_MODEL_LABEL : cloudModel,
        latencyMs: Math.round(performance.now() - t0),
        sdkMode: decision.sdkMode,
        isFallback: decision.isFallback,
        mock: true,
        // The mock never opens a connection; this is what the real call would send.
        bytesOut: bytesOutFor(decision.source, req),
      };
    },
  };
}
