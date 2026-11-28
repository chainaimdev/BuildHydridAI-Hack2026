// Privacy rule 2 (Design V3.1 §7): the gate refuses any cloud-bound request with an image,
// and anything but text from the search tab.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkGate, requestBytes, previewParts, SEARCH_MODULE_ID } from "../src/lib/pudavai/gate.ts";
import type { ContentPart, DataClass, SdkInferenceMode } from "../src/lib/hybrid/types.ts";

const MODES: SdkInferenceMode[] = ["prefer_on_device", "only_on_device", "prefer_in_cloud", "only_in_cloud"];
const CLOUD_CAPABLE = MODES.filter((m) => m !== "only_on_device");
const CLASSES: DataClass[] = ["private_image", "private_words", "public_video", "general"];
const MODULES = [SEARCH_MODULE_ID, "catalogue-index", "how-it-works"];

const text: ContentPart = { kind: "text", text: "hello" };
const image: ContentPart = { kind: "image", mimeType: "image/jpeg", base64: "/9j/AAAA", bytes: 6 };
const png: ContentPart = { kind: "image", mimeType: "image/png", base64: "iVBORw0KGgo=", bytes: 8 };
const video: ContentPart = { kind: "video", mimeType: "video/mp4", base64: "AAAAIGZ0eXA=", bytes: 8 };

test("an image part is refused on every cloud-capable mode, from every module and data class", () => {
  for (const sdkMode of CLOUD_CAPABLE)
    for (const moduleId of MODULES)
      for (const dataClass of CLASSES)
        for (const img of [image, png]) {
          const g = checkGate({ sdkMode, parts: [text, img], moduleId, dataClass });
          assert.equal(g.allowed, false, `${sdkMode}/${moduleId}/${dataClass}`);
        }
});

test("the search tab may send only text to the cloud (video refused too)", () => {
  for (const sdkMode of CLOUD_CAPABLE) {
    assert.equal(checkGate({ sdkMode, parts: [text, video], moduleId: SEARCH_MODULE_ID, dataClass: "public_video" }).allowed, false);
    assert.equal(checkGate({ sdkMode, parts: [text], moduleId: SEARCH_MODULE_ID, dataClass: "private_words" }).allowed, true);
  }
});

test("a private_image request is refused on any cloud-capable mode even with text only", () => {
  for (const sdkMode of CLOUD_CAPABLE)
    assert.equal(checkGate({ sdkMode, parts: [text], moduleId: SEARCH_MODULE_ID, dataClass: "private_image" }).allowed, false);
});

test("a video goes to the cloud only as public_video from outside the search tab", () => {
  assert.equal(checkGate({ sdkMode: "only_in_cloud", parts: [text, video], moduleId: "catalogue-index", dataClass: "public_video" }).allowed, true);
  for (const dataClass of ["private_words", "general"] as const)
    assert.equal(checkGate({ sdkMode: "only_in_cloud", parts: [text, video], moduleId: "catalogue-index", dataClass }).allowed, false);
});

test("ONLY_ON_DEVICE requests pass: nothing can leave", () => {
  const g = checkGate({ sdkMode: "only_on_device", parts: [text, image], moduleId: SEARCH_MODULE_ID, dataClass: "private_image" });
  assert.equal(g.allowed, true);
  assert.equal(g.allowed && g.cloudCapable, false);
});

test("requestBytes counts the exact JSON contents body (media as base64)", () => {
  const body = JSON.stringify({ contents: [{ role: "user", parts: [{ text: "hello" }, { inlineData: { mimeType: "image/jpeg", data: "/9j/AAAA" } }] }] });
  assert.equal(requestBytes([text, image]), new TextEncoder().encode(body).length);
  assert.equal(requestBytes([{ kind: "text", text: "₹" }]), new TextEncoder().encode(JSON.stringify({ contents: [{ role: "user", parts: [{ text: "₹" }] }] })).length);
});

test("preview shows text verbatim and media only by type and size", () => {
  const p = previewParts([text, video]);
  assert.match(p, /hello/);
  assert.match(p, /\[video\/mp4, 8 B\]/);
  assert.doesNotMatch(p, /AAAAIGZ0eXA=/);
});
