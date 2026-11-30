"use client";

/**
 * On-device speech input for the Web experience chat. On-device ONLY.
 *
 * Her words are private (CLAUDE.md rule 3: they stay on device while
 * pudavai_allow_cloud_words is false). The browser's default SpeechRecognition
 * sends audio to a speech service, so the default is never used here: the mic
 * works only when SpeechRecognition.available({ processLocally: true }) reports
 * "available", and recognition then runs with processLocally = true. There is
 * no cloud fallback on any error.
 *
 * Nothing here touches the speech API until she clicks the mic. Checking on page
 * load would start the browser's speech machinery for every visitor, including
 * those who never speak, and it crashed the renderer in Playwright's headless
 * shell (which lacks the on-device speech component). So the first click checks,
 * and acts on the answer.
 *
 * Why available() and not a read-back: setting `rec.processLocally = true` and
 * reading it back succeeds on any object, so it cannot tell whether the browser
 * will really keep the audio local. available() is the browser's own answer.
 * (MDN: SpeechRecognition.available(), processLocally.)
 *
 * "downloadable" means the on-device language pack (~60 MB in Chrome) is not
 * installed; install() fetches it on her explicit second click. The pack runs
 * locally once installed.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type VoiceStatus =
  | "idle" // not checked yet: nothing has touched the speech API
  | "checking"
  | "unsupported" // no SpeechRecognition, or no on-device API in this browser
  | "unavailable" // the browser says on-device recognition is not possible here
  | "downloadable"
  | "downloading"
  | "available"
  | "listening"
  | "error";

type Availability = "available" | "downloadable" | "downloading" | "unavailable";
interface OnDeviceOptions {
  langs: string[];
  processLocally: true;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
interface SpeechRecognitionCtor {
  new (): SpeechRecognitionLike;
  available?(o: OnDeviceOptions): Promise<Availability>;
  install?(o: OnDeviceOptions): Promise<boolean>;
}

function ctor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const REASON: Record<VoiceStatus, string> = {
  idle: "Voice input, on this device only. Click to check whether this browser can recognise speech locally.",
  checking: "Checking for on-device speech…",
  unsupported: "This browser has no on-device speech recognition, so the mic is off. Audio is never sent to a speech service.",
  unavailable: "On-device speech is not available here, so the mic is off. Audio is never sent to a speech service.",
  downloadable: "Click again to download the on-device English speech pack. After that, speech is read on this device.",
  downloading: "The on-device speech pack is downloading…",
  available: "Speak: recognised on this device, never sent.",
  listening: "Listening, on this device…",
  error: "Speech recognition stopped with an error. Nothing was sent.",
};

export function useOnDeviceSpeech({ lang = "en-US", onText }: { lang?: string; onText(text: string): void }) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [detail, setDetail] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);
  // Stop any recognition still running when the panel unmounts.
  useEffect(() => () => recRef.current?.stop(), []);

  /** Asks the browser, on her click. Returns the answer so the caller can act on it at once. */
  const check = useCallback(async (): Promise<VoiceStatus> => {
    const SR = ctor();
    const proto = SR ? (SR as unknown as { prototype: object }).prototype : null;
    // No static available() means no on-device path the browser can vouch for.
    if (!SR || typeof SR.available !== "function" || !proto || !("processLocally" in proto)) {
      setStatus("unsupported");
      return "unsupported";
    }
    setStatus("checking");
    let s: VoiceStatus;
    try {
      s = await SR.available({ langs: [lang], processLocally: true });
    } catch {
      s = "unavailable";
    }
    setStatus(s);
    return s;
  }, [lang]);

  const start = useCallback(() => {
    const SR = ctor();
    if (!SR) return;
    const rec = new SR();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.processLocally = true;
    rec.onresult = (ev) => {
      const t = ev.results[0]?.[0]?.transcript?.trim();
      if (t) onTextRef.current(t);
    };
    rec.onerror = (ev) => {
      // No fallback: an error ends the attempt, and nothing is retried in the cloud.
      setDetail(ev.error);
      setStatus("error");
    };
    rec.onend = () => {
      recRef.current = null;
      setStatus((s) => (s === "listening" ? "available" : s));
    };
    recRef.current = rec;
    setDetail(null);
    setStatus("listening");
    rec.start();
  }, [lang]);

  const install = useCallback(async () => {
    const SR = ctor();
    if (!SR?.install) return;
    setStatus("downloading");
    try {
      await SR.install({ langs: [lang], processLocally: true });
    } finally {
      await check();
    }
  }, [lang, check]);

  /** One click handler for the mic button, whatever the state. */
  const toggle = useCallback(async () => {
    if (status === "listening") return recRef.current?.stop();
    if (status === "downloadable") return install();
    if (status === "available") return start();
    // idle or error: ask the browser now, and start straight away if it can.
    if (status === "idle" || status === "error") {
      setDetail(null);
      if ((await check()) === "available") start();
    }
  }, [status, start, install, check]);

  const usable = status === "idle" || status === "available" || status === "listening" || status === "downloadable" || status === "error";
  return { status, usable, toggle, reason: detail ? `${REASON[status]} (${detail})` : REASON[status] };
}
