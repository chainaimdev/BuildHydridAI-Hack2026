/**
 * Privacy rule 5 (Design V3.1 §7, §10): no image bytes leave during a search.
 *
 * Records EVERY request the page makes from the moment she adds her photo until
 * the mandates are signed, and fails on:
 *   - any request that is not a GET (nothing may be uploaded at all), or
 *   - any request whose URL or body carries JPEG/PNG data, raw or base64.
 * Runs once with Gemini Nano ready and once with no local model (manual chips).
 *
 * Tabs are How it works -> Seller -> Buyer. The buyer's flow is a conversation:
 * "Add the photo" reveals the framer in the thread, and sending makes the wish
 * and ranks in one action.
 *
 * Fixtures (tests/e2e/fixtures) are synthetic and made with ffmpeg:
 *   seller-clip.mp4  6 s VP9: 4 s maroon with a gold band, then 2 s navy
 *   saree-photo.png  maroon with a gold band
 */
import { test, expect, type Page, type Request } from "@playwright/test";
import path from "node:path";
import { readFileSync } from "node:fs";

const FIX = path.join(__dirname, "fixtures");

const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** base64 of the JPEG / PNG magic numbers as they appear at the start of inline data. */
const B64_SIGNATURES = ["/9j/", "iVBORw0KGgo"];

interface Recorder {
  all: { method: string; url: string }[];
  problems: string[];
  stop(): void;
}

function recordRequests(page: Page): Recorder {
  const rec: Recorder = { all: [], problems: [], stop: () => page.off("request", onRequest) };
  function onRequest(req: Request) {
    const url = req.url();
    const method = req.method();
    rec.all.push({ method, url });
    if (method !== "GET") rec.problems.push(`${method} ${url}`);
    const body = req.postDataBuffer();
    if (body && (body.includes(JPEG_MAGIC) || body.includes(PNG_MAGIC))) rec.problems.push(`image bytes in body of ${method} ${url}`);
    const text = `${url}\n${body ? body.toString("latin1") : ""}`;
    for (const sig of B64_SIGNATURES) if (text.includes(sig)) rec.problems.push(`base64 image (${sig}) in ${method} ${url}`);
    if (/googleapis\.com|firebase/i.test(new URL(url).hostname)) rec.problems.push(`request to ${url}`);
  }
  page.on("request", onRequest);
  return rec;
}

async function signIn(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Continue anonymously/ }).click();
  // Tabs are How it works -> Seller -> Buyer, and the explainer is the landing tab.
  await expect(page.getByRole("tab", { name: /How it works/ })).toBeVisible();
}

/** Operator indexes the fixture clip (call B, mock cloud) and saves it to this browser. */
async function indexFixtureClip(page: Page) {
  await page.getByRole("tab", { name: /Seller/ }).click();
  // The catalogue is the landing view of the Seller tab; the indexing flow opens from it.
  await page.getByRole("button", { name: /Index a clip/ }).click();
  await page.getByTestId("video-input").setInputFiles({
    name: "seller-clip.mp4",
    mimeType: "video/mp4",
    buffer: readFileSync(path.join(FIX, "seller-clip.mp4")),
  });
  await expect(page.getByText(/6\.0 s · 640×360/)).toBeVisible();
  await page.getByLabel("Seller name").fill("Test Weavers");
  await page.getByLabel("Price per saree (₹)").fill("8500");
  await page.getByTestId("index-video").click();
  const preview = page.getByTestId("index-preview");
  await expect(preview).toBeVisible();
  // The stamp reads the source from the response, and the call was in the cloud.
  await expect(page.getByTestId("stamp").first()).toHaveAttribute("data-source", "in_cloud");
  await page.getByTestId("save-entries").click();
  await expect(page.getByText(/1 saree saved in this browser/)).toBeVisible();
}

async function searchToApproval(page: Page, expectManual: boolean) {
  await page.getByRole("tab", { name: /Buyer/ }).click();
  // Framing happens in the transcript, so the framer is revealed first.
  await page.getByRole("button", { name: /Add the photo/ }).click();
  await page.getByTestId("photo-input").setInputFiles(path.join(FIX, "saree-photo.png"));
  await expect(page.getByTestId("framer-image")).toBeVisible();
  await page.getByTestId("use-frame").click();
  await page
    .getByTestId("memory-input")
    .fill("Amma's maroon silk with a gold zari border and mango buttas, worn at Lakshmi's wedding in Mylapore, phone 9840012345");
  await page.getByTestId("make-wish").click();

  const wishCard = page.getByTestId("wish-card");
  await expect(wishCard).toBeVisible();
  if (expectManual) {
    await expect(wishCard.getByText(/no AI call/)).toBeVisible();
    await expect(wishCard.getByText(/Manual mode/)).toBeVisible();
  } else {
    await expect(wishCard.getByTestId("stamp")).toHaveAttribute("data-source", "on_device");
    await expect(wishCard.getByText("Made on this device")).toBeVisible();
  }
  // The wish holds list choices only: none of her story is in it.
  const wishText = await wishCard.innerText();
  for (const leak of ["Lakshmi", "Mylapore", "Amma", "9840012345"]) expect(wishText).not.toContain(leak);

  // Sending makes the wish AND ranks, so matches are already up; this reloads
  // the catalogue and re-ranks, which must not send anything either.
  await page.getByTestId("find-matches").click();
  const first = page.getByTestId("match").first();
  await expect(first).toBeVisible();
  await expect(first.getByText(/Test Weavers/)).toBeVisible();
  await first.getByTestId("choose").click();

  await expect(page.getByText(/Test mode · no money moves/)).toBeVisible();
  await page.getByTestId("approve").click();
  const mandates = page.getByTestId("mandates");
  await expect(mandates.getByText(/Intent mandate verified/)).toBeVisible();
  await expect(mandates.getByText(/Cart mandate verified/)).toBeVisible();

  await expect(page.getByTestId("what-leaves").getByText("0 B sent")).toBeVisible();
}

test("Nano ready: a full search sends no image bytes and uploads nothing", async ({ page }) => {
  await signIn(page);
  await indexFixtureClip(page);
  const rec = recordRequests(page);
  await searchToApproval(page, false);
  rec.stop();
  expect(rec.problems, rec.problems.join("\n")).toEqual([]);
  // The on-device call is in the call log with 0 bytes sent.
  await page.getByRole("tab", { name: /How it works/ }).click();
  const row = page.getByTestId("call-log").locator("tbody tr").filter({ hasText: "wish" });
  await expect(row).toContainText("ONLY_ON_DEVICE");
  await expect(row).toContainText("on_device");
  await expect(row).toContainText("0 B");
});

test("No local model: the search completes with manual chips and sends no image bytes", async ({ page }) => {
  await signIn(page);
  await indexFixtureClip(page);
  await page.getByRole("button", { name: "Local model unavailable" }).click();
  await page.getByRole("tab", { name: /Buyer/ }).click();
  await expect(page.getByTestId("model-status")).toHaveAttribute("data-nano", "unavailable");
  const rec = recordRequests(page);
  await searchToApproval(page, true);
  rec.stop();
  expect(rec.problems, rec.problems.join("\n")).toEqual([]);
  // No AI call was made for the wish at all.
  await page.getByRole("tab", { name: /How it works/ }).click();
  await expect(page.getByTestId("call-log").locator("tbody tr").filter({ hasText: "wish" })).toHaveCount(0);
});

test("control: the recorder does catch image bytes when a page sends them", async ({ page }) => {
  await page.goto("/");
  const rec = recordRequests(page);
  await page.evaluate(async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    await fetch("/leak-b64", { method: "POST", body: JSON.stringify({ data: "/9j/4AAQSkZJRgABAQ" }) }).catch(() => {});
    await fetch("/leak-raw", { method: "POST", body: png }).catch(() => {});
  });
  rec.stop();
  expect(rec.problems.some((p) => p.includes("base64 image (/9j/)"))).toBe(true);
  expect(rec.problems.some((p) => p.includes("image bytes in body"))).toBe(true);
  expect(rec.problems.filter((p) => p.startsWith("POST")).length).toBe(2);
});
