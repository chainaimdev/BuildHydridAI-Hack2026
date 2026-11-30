// Run: npm test   (node:test with built-in TypeScript type stripping)
import { test } from "node:test";
import assert from "node:assert/strict";
import { decideRoute } from "../src/lib/firebase/router.ts";
import type { RouteInput } from "../src/lib/hybrid/types.ts";

const rc = {
  ai_cloud_model: "gemini-3.5-flash-lite",
  ai_quick_task_mode: "prefer_on_device",
  ai_deep_task_mode: "prefer_in_cloud",
  ai_max_on_device_chars: 6000,
  cloud_requires_consent: true,
  pudavai_colour_tau: 14,
  pudavai_top_k: 5,
  pudavai_allow_cloud_words: false,
} as const;
const base: RouteInput = { toggle: "auto", taskType: "quick", nano: "ready", online: true, inputChars: 100, rc: { ...rc }, cloudConsent: "always" };
const r = (p: Partial<RouteInput>) => decideRoute({ ...base, ...p });

test("auto + quick + nano ready → on-device", () => {
  const d = r({});
  assert.equal(d.sdkMode, "prefer_on_device");
  assert.equal(d.source, "on_device");
  assert.equal(d.isFallback, false);
});
test("auto + quick + nano downloading → cloud fallback", () => {
  const d = r({ nano: "downloading" });
  assert.equal(d.source, "in_cloud");
  assert.equal(d.isFallback, true);
});
test("auto + deep → prefer_in_cloud → cloud", () => {
  assert.equal(r({ taskType: "deep" }).sdkMode, "prefer_in_cloud");
  assert.equal(r({ taskType: "deep" }).source, "in_cloud");
});
test("auto + deep offline → on-device fallback", () => {
  const d = r({ taskType: "deep", online: false });
  assert.equal(d.source, "on_device");
  assert.equal(d.isFallback, true);
});
test("cloud forced offline → blocked with clean error", () => {
  const d = r({ toggle: "cloud", online: false });
  assert.equal(d.sdkMode, "only_in_cloud");
  assert.equal(d.source, null);
  assert.equal(d.error?.code, "cloud_offline");
});
test("local forced while downloading → waits for download", () => {
  const d = r({ toggle: "local", nano: "downloading" });
  assert.equal(d.sdkMode, "only_on_device");
  assert.equal(d.waitsForDownload, true);
});
test("local forced + unavailable → blocked", () => {
  assert.equal(r({ toggle: "local", nano: "unavailable" }).error?.code, "nano_unavailable");
});
test("long input in auto goes to cloud", () => {
  assert.equal(r({ inputChars: 9000 }).sdkMode, "prefer_in_cloud");
});
test("offline + nano unavailable in auto → no engine", () => {
  assert.equal(r({ online: false, nano: "unavailable" }).error?.code, "no_engine");
});

// ---- Cloud permission (consent) ----
test("no consent: auto + quick + nano ready → ONLY_ON_DEVICE, runs locally", () => {
  const d = r({ cloudConsent: "none" });
  assert.equal(d.sdkMode, "only_on_device");
  assert.equal(d.source, "on_device");
});
test("no cloud mode without consent: every toggle/task/input stays off the cloud", () => {
  for (const toggle of ["auto", "local", "cloud"] as const)
    for (const taskType of ["quick", "deep"] as const)
      for (const nano of ["ready", "downloadable", "downloading", "unavailable"] as const)
        for (const online of [true, false])
          for (const inputChars of [100, 9000]) {
            const d = r({ cloudConsent: "none", toggle, taskType, nano, online, inputChars });
            assert.equal(d.sdkMode, "only_on_device", `${toggle}/${taskType}/${nano}/${online}/${inputChars}`);
            assert.notEqual(d.source, "in_cloud");
          }
});
test("no consent + nano downloading → waits locally (no silent cloud fallback)", () => {
  const d = r({ cloudConsent: "none", nano: "downloading" });
  assert.equal(d.source, "on_device");
  assert.equal(d.waitsForDownload, true);
});
test("no consent + nano unavailable + online → needs_permission", () => {
  const d = r({ cloudConsent: "none", nano: "unavailable" });
  assert.equal(d.source, null);
  assert.equal(d.error?.code, "needs_permission");
});
test("no consent + cloud requested → needs_permission even if Nano is ready", () => {
  const d = r({ cloudConsent: "none", toggle: "cloud", taskType: "deep" });
  assert.equal(d.error?.code, "needs_permission");
  assert.equal(d.source, null);
});
test("no consent + deep task + nano ready → handled on-device", () => {
  const d = r({ cloudConsent: "none", taskType: "deep" });
  assert.equal(d.source, "on_device");
});
test("consent once → cloud allowed", () => {
  const d = r({ cloudConsent: "once", toggle: "cloud" });
  assert.equal(d.sdkMode, "only_in_cloud");
  assert.equal(d.source, "in_cloud");
});
test("RC cloud_requires_consent=false → old prefer_* behaviour", () => {
  const d = r({ cloudConsent: "none", nano: "downloading", rc: { ...rc, cloud_requires_consent: false } });
  assert.equal(d.sdkMode, "prefer_on_device");
  assert.equal(d.source, "in_cloud");
  assert.equal(d.isFallback, true);
});
test("Inspector shows a Cloud permission step", () => {
  const step = r({ cloudConsent: "none" }).steps.find((s) => s.label === "Cloud permission");
  assert.equal(step?.value, "Off");
});

// ---- Heirloom Finder data-class rules (Design V3.1 §7) ----
const TOGGLES = ["auto", "local", "cloud"] as const;
const TASKS = ["quick", "deep"] as const;
const NANOS = ["ready", "downloadable", "downloading", "unavailable"] as const;
const CONSENTS = ["none", "once", "always"] as const;

test("rule 1: a private image only ever gets ONLY_ON_DEVICE — every toggle, task, consent, Nano status, network, input size and RC", () => {
  let n = 0;
  for (const toggle of TOGGLES)
    for (const taskType of TASKS)
      for (const nano of NANOS)
        for (const online of [true, false])
          for (const cloudConsent of CONSENTS)
            for (const inputChars of [0, 100, 9000])
              for (const cloud_requires_consent of [true, false])
                for (const pudavai_allow_cloud_words of [true, false]) {
                  const d = r({
                    dataClass: "private_image",
                    toggle,
                    taskType,
                    nano,
                    online,
                    cloudConsent,
                    inputChars,
                    rc: { ...rc, cloud_requires_consent, pudavai_allow_cloud_words },
                  });
                  const at = `${toggle}/${taskType}/${nano}/${online}/${cloudConsent}/${inputChars}/${cloud_requires_consent}/${pudavai_allow_cloud_words}`;
                  assert.equal(d.sdkMode, "only_on_device", at);
                  assert.notEqual(d.source, "in_cloud", at);
                  assert.notEqual(d.isFallback, true, at);
                  // Never offer the cloud: no consent prompt, no "switch mode" suggestion.
                  assert.notEqual(d.error?.code, "needs_permission", at);
                  assert.equal(d.error?.suggestion, undefined, at);
                  n++;
                }
  assert.equal(n, 3 * 2 * 4 * 2 * 3 * 3 * 2 * 2);
});

test("rule 1: closes the old gap — consent Always + Auto + Nano not ready no longer falls back to the cloud", () => {
  const before = r({ cloudConsent: "always", nano: "unavailable" });
  assert.equal(before.source, "in_cloud"); // general text: the shell's behaviour, unchanged
  const d = r({ cloudConsent: "always", nano: "unavailable", dataClass: "private_image" });
  assert.equal(d.source, null);
  assert.equal(d.error?.code, "nano_unavailable");
});

test("rule 1: private image with Nano ready runs on-device; while downloading it waits locally", () => {
  assert.equal(r({ dataClass: "private_image", toggle: "cloud" }).source, "on_device");
  const d = r({ dataClass: "private_image", nano: "downloading", cloudConsent: "always" });
  assert.equal(d.source, "on_device");
  assert.equal(d.waitsForDownload, true);
});

test("rule 1: private image, Nano downloadable → blocked nano_not_downloaded (manual chips)", () => {
  assert.equal(r({ dataClass: "private_image", nano: "downloadable" }).error?.code, "nano_not_downloaded");
});

test("rule 2: a public video always gets ONLY_IN_CLOUD", () => {
  for (const toggle of TOGGLES)
    for (const taskType of TASKS)
      for (const nano of NANOS)
        for (const cloudConsent of CONSENTS) {
          const d = r({ dataClass: "public_video", toggle, taskType, nano, cloudConsent, online: true });
          assert.equal(d.sdkMode, "only_in_cloud");
          assert.equal(d.source, "in_cloud");
        }
});

test("rule 2: public video offline → cloud_offline, with no on-device suggestion", () => {
  const d = r({ dataClass: "public_video", online: false });
  assert.equal(d.source, null);
  assert.equal(d.error?.code, "cloud_offline");
  assert.equal(d.error?.suggestion, undefined);
});

test("rule 3: private words stay on device while RC pudavai_allow_cloud_words is false (default)", () => {
  for (const cloudConsent of CONSENTS)
    for (const nano of NANOS) {
      const d = r({ dataClass: "private_words", cloudConsent, nano, toggle: "cloud" });
      assert.equal(d.sdkMode, "only_on_device");
      assert.notEqual(d.source, "in_cloud");
    }
});

test("rule 3: with pudavai_allow_cloud_words, private words follow the consent rules", () => {
  const allow = { ...rc, pudavai_allow_cloud_words: true };
  const off = r({ dataClass: "private_words", rc: allow, cloudConsent: "none", nano: "unavailable" });
  assert.equal(off.error?.code, "needs_permission");
  const once = r({ dataClass: "private_words", rc: allow, cloudConsent: "once", nano: "unavailable" });
  assert.equal(once.source, "in_cloud");
});

test("Inspector shows the data class step and why consent does not apply", () => {
  const d = r({ dataClass: "private_image", cloudConsent: "always" });
  assert.equal(d.steps.find((s) => s.label === "Data class")?.value, "Private image");
  assert.match(d.steps.find((s) => s.label === "Cloud permission")?.value ?? "", /never leaves/);
});
