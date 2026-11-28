/**
 * Shared domain types. String values for SdkInferenceMode / InferenceSource
 * match the Firebase JS SDK constants exactly (firebase/ai v13:
 * InferenceMode.PREFER_ON_DEVICE === "prefer_on_device", InferenceSource.ON_DEVICE === "on_device"),
 * so the real adapter can pass them straight through.
 */
import type { ColourName, ColourRole, Fabric, BorderType, Motif, Zari, Occasion, Provenance, EntrySource } from "@/lib/pudavai/vocabulary";

/** What the user picks in the input card. */
export type TaskType = "quick" | "deep";

/** UI mode toggle: Auto | Local | Cloud. */
export type ModeToggle = "auto" | "local" | "cloud";

export type SdkInferenceMode =
  | "prefer_on_device"
  | "only_on_device"
  | "prefer_in_cloud"
  | "only_in_cloud";

export type InferenceSource = "on_device" | "in_cloud";

/** Gemini Nano readiness as reported by Chrome's LanguageModel.availability(). */
export type NanoStatus = "ready" | "downloadable" | "downloading" | "unavailable";

export type AppCheckStatus = "verified" | "pending" | "failed" | "not_configured";

export interface RemoteConfigValues {
  /** Cloud model used for fallback / cloud-only runs. */
  ai_cloud_model: string;
  /** SDK mode used for Auto + Quick/Private. */
  ai_quick_task_mode: SdkInferenceMode;
  /** SDK mode used for Auto + Deep/Complex. */
  ai_deep_task_mode: SdkInferenceMode;
  /** Inputs longer than this go to cloud in Auto mode (on-device context is small). */
  ai_max_on_device_chars: number;
  /**
   * If true (default), nothing goes to the cloud without the shopper's permission
   * (CloudConsent "once" or "always"). With consent "none" every request is
   * pinned to ONLY_ON_DEVICE, because PREFER_ON_DEVICE would silently fall back.
   */
  cloud_requires_consent: boolean;
  /** Pudavai: colour score fall-off (CIEDE2000 units). score = exp(-ΔE00 / tau). */
  pudavai_colour_tau: number;
  /** Pudavai: number of matches shown. */
  pudavai_top_k: number;
  /** Pudavai: allow her WORDS (never the photo) to go to the cloud when there is no local model. */
  pudavai_allow_cloud_words: boolean;
}

/** Shopper's cloud permission: Off / This request only / Always. */
export type CloudConsent = "none" | "once" | "always";

/**
 * What kind of data a request carries. Decides routing before toggle or consent.
 *   private_image  her photo (+ words): ONLY_ON_DEVICE, always — consent cannot change it
 *   private_words  her words only: on-device; cloud only if RC pudavai_allow_cloud_words and consent
 *   public_video   a seller's public video: ONLY_IN_CLOUD (the device model cannot read video)
 *   general        the shell's original text behaviour
 */
export type DataClass = "private_image" | "private_words" | "public_video" | "general";

export interface RouteInput {
  toggle: ModeToggle;
  taskType: TaskType;
  nano: NanoStatus;
  online: boolean;
  inputChars: number;
  rc: RemoteConfigValues;
  /** Shopper's cloud permission. Enforced by the router, not by modules. */
  cloudConsent: CloudConsent;
  /** Data class of the request. Omitted = "general" (the shell's original behaviour). */
  dataClass?: DataClass;
}

/* ---------------- Content parts (multimodal requests) ---------------- */

export type ImageMime = "image/jpeg" | "image/png";
export type VideoMime = "video/mp4";

export type ContentPart =
  | { kind: "text"; text: string }
  | { kind: "image"; mimeType: ImageMime; base64: string; bytes: number }
  | { kind: "video"; mimeType: VideoMime; base64: string; bytes: number };

/** Output schema to apply on device (responseConstraint) and in the cloud (responseSchema). */
export type SchemaId = "wish" | "index";

export type StepState = "pass" | "fail" | "info" | "warn";

export interface RouteStep {
  label: string;
  value: string;
  state: StepState;
}

export interface RouteDecision {
  sdkMode: SdkInferenceMode;
  /** Where the request will run, or null if it cannot run. */
  source: InferenceSource | null;
  /** True when the cloud is used only because on-device was not possible. */
  isFallback: boolean;
  /** For ONLY_ON_DEVICE while downloading: the SDK waits for the download. */
  waitsForDownload: boolean;
  /** One-sentence human explanation. */
  summary: string;
  steps: RouteStep[];
  /** Present when the run is blocked. */
  error?: { code: RouteErrorCode; message: string; suggestion?: ModeToggle };
}

export type RouteErrorCode =
  | "cloud_offline"
  | "nano_unavailable"
  | "nano_not_downloaded"
  | "no_engine"
  | "needs_permission";

export interface RunResult {
  text: string;
  source: InferenceSource;
  model: string;
  latencyMs: number;
  sdkMode: SdkInferenceMode;
  isFallback: boolean;
  /** True when produced by the mock backend. */
  mock: boolean;
  /** Fields removed from the prompt before it left the device (cloud runs only). */
  redaction?: RedactionReport;
  /** Local profile fields used on-device (never sent to the cloud). */
  profileApplied?: string[];
  /** Permission in force when this run started. */
  consent?: CloudConsent;
  /** Bytes that left the device for this call (0 when inferenceSource is on_device). */
  bytesOut?: number;
  /** Whether the output passed validation (set by the caller's validator). */
  valid?: boolean;
  /** Data class the request was routed with. */
  dataClass?: DataClass;
}

/* ---------------- Pudavai Match records ---------------- */

export type { ColourName, ColourRole, Fabric, BorderType, Motif, Zari, Occasion, Provenance, EntrySource } from "@/lib/pudavai/vocabulary";

/** CIELAB triple [L*, a*, b*] (D65). */
export type Lab = [number, number, number];

export interface WishColour {
  role: ColourRole;
  name: ColourName;
  /** Measured by code from her cropped photo; optional. */
  lab?: Lab;
}

export type WishField = "colours" | "fabric" | "borderType" | "motifs" | "zari" | "occasion";

/** Made on her device. Enum fields only — no free text anywhere. */
export interface Wish {
  colours: WishColour[];
  fabric: Fabric;
  borderType: BorderType;
  motifs: Motif[];
  zari: Zari;
  occasion: Occasion;
  provenance: Partial<Record<WishField, Provenance>>;
}

export interface PaletteColour {
  lab: Lab;
  /** Share of the sampled pixels (0..1). */
  share: number;
}

/** Made in the cloud (one per saree in a seller video), checked by the operator. */
export interface CatalogueEntry {
  id: string;
  sellerName: string;
  /** Path of the clip under /catalogue/clips/, or "session:<id>" for a clip kept in this browser. */
  clipPath: string;
  priceInr: number;
  startSec: number;
  endSec: number;
  bestSec: number;
  colours: { role: ColourRole; name: ColourName }[];
  fabric: Fabric;
  borderType: BorderType;
  motifs: Motif[];
  zari: Zari;
  /** Lab colours with coverage, measured by code on the frame at bestSec. */
  palette: PaletteColour[];
  source: EntrySource;
}

/** One row of the call log: extends RunResult with what the call was. */
export interface CallRecord extends RunResult {
  id: string;
  call: "wish" | "index" | "text";
  purpose: string;
  moduleId: string;
  at: number;
}

/* ---------------- Privacy ---------------- */

export type RedactionTag = "EMAIL" | "UPI" | "CARD" | "PHONE" | "DATE" | "PIN" | "ADDRESS" | "NAME";

export interface RedactionReport {
  fields: { tag: RedactionTag; count: number }[];
  /** Total number of values replaced. */
  total: number;
}

/* ---------------- Shopping (C2B, individual customers) ---------------- */

export type ProductCategory = "apparel" | "fabric" | "electronics";

export interface SellerQuote {
  sellerId: string;
  /** Always prefixed "Demo seller" in this build. */
  sellerName: string;
  /** INR per unit (per metre for fabric). */
  unitPrice: number;
  deliveryDays: number;
  deliveryFee: number;
  rating: number;
}

export interface SpecRow {
  key: string;
  label: string;
  value: string;
  /** Plain-language meaning for a non-technical shopper. */
  plain: string;
}

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  /** e.g. kurti, saree, shirt, headphones, smartphone, laptop. */
  type: string;
  brand: string;
  colors: string[];
  sizes?: string[];
  material?: string;
  /** e.g. ethnic, casual, formal, festive, office, minimal. */
  styles: string[];
  occasions: string[];
  /** "piece" or "metre" (fabric sold by length for personal tailoring). */
  unit: "piece" | "metre";
  description: string;
  specs?: SpecRow[];
  pros?: string[];
  cons?: string[];
  quotes: SellerQuote[];
}

export interface ShoppingRequirement {
  /** Original text, kept on device. */
  text: string;
  category?: ProductCategory;
  type?: string;
  budgetMin?: number;
  budgetMax?: number;
  size?: string;
  color?: string;
  material?: string;
  occasion?: string;
  style?: string;
  /** Individual order quantity (pieces or metres). Default 1. */
  quantity: number;
  keywords: string[];
}

export interface MatchReason {
  label: string;
  ok: boolean;
}

export interface MatchedOption {
  product: Product;
  /** 0–100 requirement match. */
  score: number;
  reasons: MatchReason[];
  /** Points added on-device from the local profile. */
  profileBoost: number;
  profileReasons: string[];
  bestQuote: SellerQuote;
}

export interface PriceQuote {
  unitPrice: number;
  quantity: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
}

export interface ShoppingProfile {
  topSize?: string;
  bottomSize?: string;
  footwearSize?: string;
  brands: string[];
  styles: string[];
  colors: string[];
  budgetMin?: number;
  budgetMax?: number;
  updatedAt: number;
}

export type OrderStatus = "placed" | "accepted" | "packed" | "shipped" | "delivered";

export interface Order {
  id: string;
  uid: string;
  productId: string;
  productName: string;
  sellerName: string;
  unit: "piece" | "metre";
  quantity: number;
  size?: string;
  color?: string;
  price: PriceQuote;
  payment: "pay_on_delivery_demo";
  status: OrderStatus;
  history: { status: OrderStatus; at: number }[];
  createdAt: number;
  sync: SyncState;
  /** The delivery address is NOT part of the order document; it stays on this device. */
  addressOnDevice: boolean;
}

export type SyncState = "synced" | "queued";

export interface SavedRun {
  id: string;
  uid: string;
  moduleId: string;
  input: string;
  taskType: TaskType;
  toggle: ModeToggle;
  result: RunResult;
  createdAt: number;
  sync: SyncState;
}

export interface DemoUser {
  uid: string;
  displayName: string;
  isAnonymous: boolean;
}
