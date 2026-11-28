"use client";

/**
 * Single client-side store for HybridCart AI. Holds runtime capability
 * (network, Gemini Nano), Remote Config, cloud permission, the local profile,
 * orders and request history, and exposes actions. Components read from
 * useHybrid(); they never call Firebase directly.
 *
 * Privacy guarantees enforced HERE (no module can bypass them):
 *  1. Routing goes through decideRoute(), which pins every request to
 *     ONLY_ON_DEVICE unless the shopper allowed the cloud.
 *  2. Whenever the SDK mode could reach the cloud (anything but
 *     ONLY_ON_DEVICE), the FINAL prompt is passed through redact() and the
 *     local profile is withheld. Only ONLY_ON_DEVICE prompts get the profile.
 *  3. History written to the (cloud) RunStore holds redacted text only; orders
 *     never contain the address or the profile.
 *  4. (Pudavai) Requests carry a data class; the router pins private images to
 *     ONLY_ON_DEVICE whatever the toggle or consent, and the gate (lib/pudavai/gate)
 *     refuses any cloud-capable request that carries an image, or anything but
 *     text from the search tab. Private requests are logged without their text.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { getServices, decideRoute } from "@/lib/firebase";
import { REMOTE_CONFIG_DEFAULTS, type RemoteConfigSnapshot } from "@/lib/firebase/remoteConfig";
import type {
  AppCheckStatus,
  CallRecord,
  CloudConsent,
  ContentPart,
  DataClass,
  DemoUser,
  MatchedOption,
  ModeToggle,
  NanoStatus,
  Order,
  PriceQuote,
  RemoteConfigValues,
  RouteDecision,
  RunResult,
  SavedRun,
  SchemaId,
  ShoppingProfile,
  ShoppingRequirement,
  TaskType,
} from "@/lib/hybrid/types";
import { getModule, MODULES } from "@/modules/registry";
import { redact } from "@/modules/private-redact";
import { ProfileStore, toLocalContext } from "@/lib/shop/profile";
import { profileFieldsUsed } from "@/lib/shop/match";
import { appConfig } from "@/lib/config";
import { checkGate, previewParts } from "@/lib/pudavai/gate";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface AskRequest {
  moduleId: string;
  /** Short label for the Inspector / history, e.g. "Spec breakdown". */
  purpose: string;
  /** Shopper's text. May contain personal data; the store redacts it on cloud paths. */
  userText: string;
  taskType: TaskType;
  /** This step only makes sense in the cloud (e.g. wider market search). */
  forceCloud?: boolean;
  /** Profile is used on-device for re-ranking after this call (Inspector reporting). */
  rerankWithProfile?: boolean;
  /**
   * Build the prompt. `localContext` is the on-device profile summary, or null
   * on any path that may reach the cloud. Not used when `parts` is given.
   */
  buildPrompt?(text: string, localContext: string | null): string;
  /** Mock backend only. */
  mockRespond?(text: string, localContext: string | null): string;
  /**
   * Multimodal content sent as-is (instruction text first). Text parts are redacted on
   * any cloud-capable path; image parts never reach one (router + gate).
   */
  parts?: ContentPart[];
  /** Routing data class. Omitted = "general" (the shell's original text behaviour). */
  dataClass?: DataClass;
  /** Output schema applied on device and in the cloud. */
  schemaId?: SchemaId;
  /** Call-log label. */
  call?: CallRecord["call"];
  /** Validates the reply; the result is recorded as `valid` on the run and in the call log. */
  validate?(text: string): boolean;
  /** Called with the error whenever this request ends without a result (blocked, refused or failed). */
  onError?(err: RunError): void;
}

export interface RunError {
  purpose: string;
  message: string;
  code: string;
  suggestion?: ModeToggle;
}

export interface LastRequest {
  purpose: string;
  moduleId: string;
  decision: RouteDecision;
  result: RunResult | null;
  blocked?: string;
  at: number;
}

export interface ConsentRequest {
  purpose: string;
  reason: string;
  /** Exactly what would be sent: the redacted, profile-free prompt. */
  preview: string;
  redactedFields: { tag: string; count: number }[];
}

export type ShopStep = 1 | 2 | 3 | 4;

export interface ShopState {
  step: ShopStep;
  requirement: ShoppingRequirement | null;
  options: MatchedOption[];
  /** Engine that produced the breakdown / the latest search. */
  foundBy: "on_device" | "in_cloud" | null;
  widened: boolean;
  quantity: number;
  selectedProductId: string | null;
  selectedSellerId: string | null;
  size: string | null;
  color: string | null;
  orderId: string | null;
}

export interface CompareState {
  selected: string[];
  priorities: string;
  explain: RunResult | null;
  market: RunResult | null;
}

const INITIAL_SHOP: ShopState = {
  step: 1,
  requirement: null,
  options: [],
  foundBy: null,
  widened: false,
  quantity: 1,
  selectedProductId: null,
  selectedSellerId: null,
  size: null,
  color: null,
  orderId: null,
};

const INITIAL_COMPARE: CompareState = {
  selected: ["el-hp-quietwave-700", "el-hp-pulse-air"],
  priorities: "",
  explain: null,
  market: null,
};

interface HybridState {
  user: DemoUser | null;
  online: boolean;
  realOnline: boolean;
  simOffline: boolean;
  nano: NanoStatus;
  downloadProgress: number | null;
  appCheck: AppCheckStatus;
  rc: RemoteConfigSnapshot;
  moduleId: string;
  input: string;
  taskType: TaskType;
  toggle: ModeToggle;
  consent: CloudConsent;
  consentRequest: ConsentRequest | null;
  running: string | null;
  error: RunError | null;
  liveDecision: RouteDecision;
  lastRequest: LastRequest | null;
  runs: SavedRun[];
  orders: Order[];
  syncing: boolean;
  profile: ShoppingProfile;
  shop: ShopState;
  compare: CompareState;
  inspectorOpen: boolean;
  backend: "mock" | "firebase";
  /** Every completed AI call this session (newest first). */
  callLog: CallRecord[];
  /** Per-module UI state that survives switching tabs. */
  moduleState: Record<string, unknown>;
}

interface HybridActions {
  setModuleId(id: string): void;
  setInput(v: string): void;
  setTaskType(t: TaskType): void;
  setToggle(t: ModeToggle): void;
  setConsent(c: CloudConsent): void;
  resolveConsent(choice: "deny" | "once" | "always"): void;
  ask(req: AskRequest): Promise<RunResult | null>;
  clearError(): void;
  setShop(patch: Partial<ShopState>): void;
  resetShop(): void;
  setCompare(patch: Partial<CompareState>): void;
  placeOrder(o: {
    productId: string;
    productName: string;
    sellerName: string;
    unit: "piece" | "metre";
    quantity: number;
    size?: string;
    color?: string;
    price: PriceQuote;
  }): Promise<Order>;
  advanceOrder(id: string): Promise<void>;
  openOrder(id: string): void;
  openRun(run: SavedRun): void;
  deleteRun(id: string): Promise<void>;
  downloadModel(): Promise<void>;
  setInspectorOpen(open: boolean): void;
  /** Functional update of one module's UI state. */
  setModuleState(key: string, update: (prev: unknown) => unknown): void;
  signOut(): Promise<void>;
  demo: {
    setOffline(v: boolean): void;
    simulateDownload(): Promise<void>;
    simulateUnavailable(): void;
    resetModel(): void;
    setRc(patch: Partial<RemoteConfigValues>): void;
  };
}

const Ctx = createContext<(HybridState & HybridActions) | null>(null);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ */
/* Provider                                                            */
/* ------------------------------------------------------------------ */

export function HybridProvider({ user, children }: { user: DemoUser; children: ReactNode }) {
  const services = useMemo(() => getServices(), []);
  const [realOnline, setRealOnline] = useState(true);
  const [simOffline, setSimOffline] = useState(false);
  const [nano, setNano] = useState<NanoStatus>("ready");
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [appCheck, setAppCheck] = useState<AppCheckStatus>("pending");
  const [rc, setRcSnap] = useState<RemoteConfigSnapshot>({
    values: REMOTE_CONFIG_DEFAULTS,
    fetchedAt: 0,
    source: "defaults",
  });
  const [moduleId, setModuleIdState] = useState(() => MODULES[0].id);
  const [input, setInput] = useState("");
  const [taskType, setTaskType] = useState<TaskType>("quick");
  const [toggle, setToggle] = useState<ModeToggle>("auto");
  const [consent, setConsentState] = useState<CloudConsent>("none");
  const [consentRequest, setConsentRequest] = useState<ConsentRequest | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [error, setError] = useState<RunError | null>(null);
  const [lastRequest, setLastRequest] = useState<LastRequest | null>(null);
  const [runs, setRuns] = useState<SavedRun[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [shop, setShopState] = useState<ShopState>(INITIAL_SHOP);
  const [compare, setCompareState] = useState<CompareState>(INITIAL_COMPARE);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [callLog, setCallLog] = useState<CallRecord[]>([]);
  const [moduleState, setModuleStateMap] = useState<Record<string, unknown>>({});
  const profile = useSyncExternalStore(ProfileStore.subscribe, ProfileStore.get, ProfileStore.getServer);

  const online = realOnline && !simOffline;

  // Refs read inside async flows (written only in effects/callbacks, never during render).
  const nanoRef = useRef(nano);
  const consentRef = useRef(consent);
  const consentResolver = useRef<((c: "deny" | "once" | "always") => void) | null>(null);
  useEffect(() => {
    nanoRef.current = nano;
  }, [nano]);
  useEffect(() => {
    consentRef.current = consent;
  }, [consent]);

  // --- bootstrap: network, capability, App Check, Remote Config, history, orders
  useEffect(() => {
    const update = () => setRealOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    services.ai.checkNano().then(setNano);
    services.ai.appCheckStatus().then(setAppCheck);
    services.remoteConfig.fetchAndActivate().then(setRcSnap);
    services.runs.list(user.uid).then(setRuns);
    services.orders.list(user.uid).then(setOrders);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [services, user.uid]);

  // --- when connectivity returns, flush queued writes (history + orders)
  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    if (runs.some((r) => r.sync === "queued"))
      services.runs.flushQueue(user.uid).then((list) => {
        if (!cancelled) setRuns(list.sort((a, b) => b.createdAt - a.createdAt));
      });
    if (orders.some((o) => o.sync === "queued"))
      services.orders.flushQueue(user.uid).then((list) => {
        if (!cancelled) setOrders(list);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  const syncing = online && (runs.some((r) => r.sync === "queued") || orders.some((o) => o.sync === "queued"));

  const route = useCallback(
    (opts: { toggle: ModeToggle; taskType: TaskType; inputChars: number; consent: CloudConsent; dataClass?: DataClass }) =>
      decideRoute({
        toggle: opts.toggle,
        taskType: opts.taskType,
        nano,
        online,
        inputChars: opts.inputChars,
        rc: rc.values,
        cloudConsent: opts.consent,
        dataClass: opts.dataClass,
      }),
    [nano, online, rc.values],
  );

  const liveDecision = useMemo(
    () => route({ toggle, taskType, inputChars: input.length, consent }),
    [route, toggle, taskType, input.length, consent],
  );

  const setConsent = useCallback((c: CloudConsent) => {
    consentRef.current = c;
    setConsentState(c);
  }, []);

  const requestConsent = useCallback((req: ConsentRequest) => {
    setConsentRequest(req);
    return new Promise<"deny" | "once" | "always">((resolve) => {
      consentResolver.current = resolve;
    });
  }, []);

  const resolveConsent = useCallback((choice: "deny" | "once" | "always") => {
    setConsentRequest(null);
    consentResolver.current?.(choice);
    consentResolver.current = null;
  }, []);

  /** The one path every AI call takes. */
  const ask = useCallback(
    async (req: AskRequest): Promise<RunResult | null> => {
      const text = req.userText.trim();
      const hasParts = !!req.parts?.length;
      if ((!text && !hasParts) || running) return null;
      const dataClass: DataClass = req.dataClass ?? "general";
      const privateData = dataClass === "private_image" || dataClass === "private_words";
      const reqToggle: ModeToggle = req.forceCloud ? "cloud" : toggle;
      const decideWith = (c: CloudConsent) =>
        route({ toggle: reqToggle, taskType: req.taskType, inputChars: text.length, consent: c, dataClass });
      const buildPrompt = req.buildPrompt ?? ((t: string) => t);
      const fail = (err: RunError) => {
        setError(err);
        req.onError?.(err);
      };

      /** Redacts every text part (cloud-capable paths). Media parts are left for the gate to judge. */
      const redactParts = (parts: ContentPart[]) => {
        const counts = new Map<string, number>();
        const out = parts.map((p) => {
          if (p.kind !== "text") return p;
          const r = redact(p.text);
          for (const f of r.fields) counts.set(f.tag, (counts.get(f.tag) ?? 0) + f.count);
          return { ...p, text: r.text };
        });
        const fields = [...counts.entries()].map(([tag, count]) => ({ tag, count })) as NonNullable<RunResult["redaction"]>["fields"];
        return { parts: out, fields, total: fields.reduce((n, f) => n + f.count, 0) };
      };

      /** Safe cloud prompt: no profile, then redact the final string (or every text part). */
      const cloudPrompt = () => {
        if (hasParts) {
          const r = redactParts(req.parts!);
          return { prompt: previewParts(r.parts), fields: r.fields, total: r.total, safeText: redact(text).text };
        }
        const r = redact(buildPrompt(text, null));
        return { prompt: r.text, fields: r.fields, total: r.total, safeText: redact(text).text };
      };

      setError(null);
      let consentUsed = consentRef.current;
      let decision = decideWith(consentUsed);

      if (decision.error?.code === "needs_permission") {
        const preview = cloudPrompt();
        const choice = await requestConsent({
          purpose: req.purpose,
          reason: decision.error.message,
          preview: preview.prompt,
          redactedFields: preview.fields,
        });
        if (choice === "deny") {
          setLastRequest({ purpose: req.purpose, moduleId: req.moduleId, decision, result: null, blocked: "Cloud permission declined", at: Date.now() });
          fail({ purpose: req.purpose, message: "Kept on this device. Cloud permission was not given.", code: "needs_permission" });
          return null;
        }
        consentUsed = choice;
        setConsent(choice);
        decision = decideWith(choice);
      }

      if (!decision.source) {
        setLastRequest({ purpose: req.purpose, moduleId: req.moduleId, decision, result: null, blocked: decision.error?.message, at: Date.now() });
        fail({
          purpose: req.purpose,
          message: decision.error?.message ?? "No engine available.",
          code: decision.error?.code ?? "no_engine",
          suggestion: decision.error?.suggestion,
        });
        return null;
      }

      // Guarantee: only an ONLY_ON_DEVICE request may carry the profile or unredacted text.
      // Pudavai (parts) requests never get the shopping profile.
      const deviceOnly = decision.sdkMode === "only_on_device";
      const localContext = deviceOnly && !hasParts ? toLocalContext(ProfileStore.get()) : null;
      let prompt: string;
      let mockInput: string;
      let redaction: RunResult["redaction"];
      let outParts: ContentPart[] | undefined;
      if (deviceOnly) {
        outParts = req.parts;
        prompt = hasParts ? previewParts(req.parts!) : buildPrompt(text, localContext);
        mockInput = text;
      } else {
        const c = cloudPrompt();
        if (hasParts) outParts = redactParts(req.parts!).parts;
        prompt = c.prompt;
        mockInput = c.safeText;
        redaction = { fields: c.fields, total: c.total };
      }

      // The gate: refuses any cloud-capable request with an image, and non-text from the search tab.
      const gate = checkGate({
        sdkMode: decision.sdkMode,
        parts: outParts ?? [{ kind: "text", text: prompt }],
        moduleId: req.moduleId,
        dataClass,
      });
      if (!gate.allowed) {
        setLastRequest({ purpose: req.purpose, moduleId: req.moduleId, decision, result: null, blocked: gate.reason, at: Date.now() });
        fail({ purpose: req.purpose, message: gate.reason, code: "gate_refused" });
        return null;
      }

      setRunning(req.purpose);
      setLastRequest({ purpose: req.purpose, moduleId: req.moduleId, decision, result: null, at: Date.now() });
      try {
        if (decision.waitsForDownload) {
          while (nanoRef.current === "downloading") await sleep(100);
          if (nanoRef.current !== "ready") throw new Error("Gemini Nano download did not complete.");
        }
        const mod = getModule(req.moduleId);
        const res = await services.ai.generate({
          prompt,
          systemInstruction: mod.systemInstruction,
          decision,
          cloudModel: rc.values.ai_cloud_model,
          parts: outParts,
          schemaId: req.schemaId,
          mockText: services.ai.kind === "mock" ? req.mockRespond?.(mockInput, localContext) : undefined,
        });
        const profileFields = profileFieldsUsed(ProfileStore.get());
        const full: RunResult = {
          ...res,
          redaction,
          consent: consentUsed,
          dataClass,
          valid: req.validate ? req.validate(res.text) : undefined,
          profileApplied: localContext || req.rerankWithProfile ? profileFields : [],
        };
        setLastRequest({ purpose: req.purpose, moduleId: req.moduleId, decision, result: full, at: Date.now() });
        setCallLog((log) =>
          [
            { ...full, id: crypto.randomUUID(), call: req.call ?? "text", purpose: req.purpose, moduleId: req.moduleId, at: Date.now() },
            ...log,
          ].slice(0, 100),
        );

        // "This request" permission is spent once a cloud-capable request ran.
        if (consentUsed === "once" && !deviceOnly) setConsent("none");

        // Recent requests (cloud store): redacted text only.
        services.runs
          .save(
            {
              uid: user.uid,
              moduleId: req.moduleId,
              // Private data (her photo/words) is never written to the run store, not even redacted.
              input: privateData ? req.purpose : `${req.purpose}: ${redact(text).text}`.slice(0, 400),
              taskType: req.taskType,
              toggle: reqToggle,
              result: { ...full, text: redact(full.text).text.slice(0, 2000) },
              createdAt: Date.now(),
            },
            { online },
          )
          .then((saved) => setRuns((r) => [saved, ...r].slice(0, 50)));
        return full;
      } catch (e) {
        const err = e as { message?: string; code?: string };
        fail({ purpose: req.purpose, message: err.message ?? "Request failed.", code: err.code ?? "error" });
        return null;
      } finally {
        setRunning(null);
      }
    },
    [running, toggle, route, requestConsent, setConsent, services, rc.values.ai_cloud_model, user.uid, online],
  );

  const setModuleId = useCallback((id: string) => {
    setModuleIdState(getModule(id).id);
    setError(null);
  }, []);

  const setShop = useCallback((patch: Partial<ShopState>) => setShopState((s) => ({ ...s, ...patch })), []);
  const resetShop = useCallback(() => {
    setShopState(INITIAL_SHOP);
    setInput("");
    setError(null);
  }, []);
  const setCompare = useCallback((patch: Partial<CompareState>) => setCompareState((s) => ({ ...s, ...patch })), []);

  const placeOrder = useCallback<HybridActions["placeOrder"]>(
    async (o) => {
      const order = await services.orders.place(
        { ...o, uid: user.uid, payment: "pay_on_delivery_demo", createdAt: Date.now(), addressOnDevice: true },
        { online },
      );
      setOrders((list) => [order, ...list]);
      return order;
    },
    [services, user.uid, online],
  );

  const advanceOrder = useCallback(
    async (id: string) => {
      setOrders(await services.orders.advance(user.uid, id, { online }));
    },
    [services, user.uid, online],
  );

  const openOrder = useCallback((id: string) => {
    setModuleIdState("shop");
    setShopState((s) => ({ ...s, step: 4, orderId: id }));
  }, []);

  const openRun = useCallback((r: SavedRun) => {
    const m = getModule(r.moduleId);
    setModuleIdState(m.id);
    setError(null);
  }, []);

  const deleteRun = useCallback(
    async (id: string) => {
      await services.runs.remove(user.uid, id);
      setRuns((r) => r.filter((x) => x.id !== id));
    },
    [services, user.uid],
  );

  const downloadModel = useCallback(async () => {
    setNano("downloading");
    setDownloadProgress(0);
    try {
      await services.ai.initializeDeviceModel((p) => setDownloadProgress(p));
      setNano(services.ai.kind === "mock" ? "ready" : await services.ai.checkNano());
    } catch {
      setNano(services.ai.kind === "mock" ? "downloadable" : await services.ai.checkNano());
    } finally {
      setDownloadProgress(null);
    }
  }, [services]);

  const value = useMemo(
    () => ({
      user,
      online,
      realOnline,
      simOffline,
      nano,
      downloadProgress,
      appCheck,
      rc,
      moduleId,
      input,
      taskType,
      toggle,
      consent,
      consentRequest,
      running,
      error,
      liveDecision,
      lastRequest,
      runs,
      orders,
      syncing,
      profile,
      shop,
      compare,
      inspectorOpen,
      backend: services.ai.kind,
      callLog,
      moduleState,
      setModuleState: (key: string, update: (prev: unknown) => unknown) =>
        setModuleStateMap((m) => ({ ...m, [key]: update(m[key]) })),
      setModuleId,
      setInput,
      setTaskType,
      setToggle,
      setConsent,
      resolveConsent,
      ask,
      clearError: () => setError(null),
      setShop,
      resetShop,
      setCompare,
      placeOrder,
      advanceOrder,
      openOrder,
      openRun,
      deleteRun,
      downloadModel,
      setInspectorOpen,
      signOut: () => services.auth.signOut(),
      demo: {
        setOffline: setSimOffline,
        simulateDownload: async () => {
          if (services.ai.kind !== "mock") return;
          await downloadModel();
        },
        simulateUnavailable: () => setNano("unavailable"),
        resetModel: () => setNano(services.ai.kind === "mock" ? "ready" : nano),
        setRc: (patch: Partial<RemoteConfigValues>) =>
          setRcSnap((s) => ({ ...s, values: { ...s.values, ...patch } })),
      },
    }),
    [
      user, online, realOnline, simOffline, nano, downloadProgress, appCheck, rc, moduleId, input, taskType, toggle,
      consent, consentRequest, running, error, liveDecision, lastRequest, runs, orders, syncing, profile, shop, compare,
      inspectorOpen, callLog, moduleState, services, setModuleId, setConsent, resolveConsent, ask, setShop, resetShop, setCompare, placeOrder,
      advanceOrder, openOrder, openRun, deleteRun, downloadModel,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useHybrid() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useHybrid must be used inside <HybridProvider>");
  return v;
}

/** Per-module state kept in the store, so a tab's flow survives switching tabs. */
export function useModuleState<T extends object>(key: string, initial: T): [T, (patch: Partial<T> | ((s: T) => Partial<T>)) => void, () => void] {
  const { moduleState, setModuleState } = useHybrid();
  const state = (moduleState[key] as T | undefined) ?? initial;
  const update = useCallback(
    (patch: Partial<T> | ((s: T) => Partial<T>)) =>
      setModuleState(key, (prev) => {
        const cur = (prev as T | undefined) ?? initial;
        return { ...cur, ...(typeof patch === "function" ? patch(cur) : patch) };
      }),
    // `initial` is a constant per module.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, setModuleState],
  );
  const reset = useCallback(() => setModuleState(key, () => initial), [key, setModuleState]); // eslint-disable-line react-hooks/exhaustive-deps
  return [state, update, reset];
}

export const demoControlsEnabled = appConfig.demoControls;
