/**
 * Catalogue store (Design V3.1 §6).
 *   Published entries: /catalogue/index.json, served by Firebase Hosting with the app.
 *   Session entries: indexed by the operator in this browser, kept in IndexedDB with
 *   their video clip, until published.
 *
 * Publishing on a static host means: download the merged index.json, copy it to
 * public/catalogue/index.json, copy the listed clips to public/catalogue/clips/,
 * and redeploy. Nothing is uploaded by this code.
 */
import type { CatalogueEntry } from "@/lib/hybrid/types";
import { parsePublishedIndex, validateCatalogueEntry, type PublishedIndex } from "./index-schema";

export const INDEX_URL = "/catalogue/index.json";
export const CLIPS_BASE = "/catalogue/clips/";
export const SESSION_PREFIX = "session:";

const DB_NAME = "pudavai-match";
const DB_VERSION = 1;
const ENTRIES = "entries";
const CLIPS = "clips";

export interface StoredClip {
  id: string;
  fileName: string;
  blob: Blob;
  savedAt: number;
}

export async function loadPublishedIndex(): Promise<{ entries: CatalogueEntry[]; problems: string[] }> {
  const res = await fetch(INDEX_URL, { cache: "no-cache" });
  if (!res.ok) return { entries: [], problems: [`${INDEX_URL}: HTTP ${res.status}`] };
  return parsePublishedIndex(await res.json());
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(ENTRIES)) db.createObjectStore(ENTRIES, { keyPath: "id" });
      if (!db.objectStoreNames.contains(CLIPS)) db.createObjectStore(CLIPS, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB could not be opened."));
  });
}

async function tx<T>(stores: string[], mode: IDBTransactionMode, run: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openDb();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const t = db.transaction(stores, mode);
      const req = run(t);
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onerror = () => reject(t.error ?? new Error("IndexedDB transaction failed."));
      t.onabort = () => reject(t.error ?? new Error("IndexedDB transaction aborted."));
    });
  } finally {
    db.close();
  }
}

export async function listSessionEntries(): Promise<CatalogueEntry[]> {
  const raw = (await tx<unknown[]>([ENTRIES], "readonly", (t) => t.objectStore(ENTRIES).getAll())) ?? [];
  return raw.flatMap((r) => {
    const v = validateCatalogueEntry(r);
    return v.ok ? [v.value] : [];
  });
}

/** Saves entries and (once) the clip they point at. */
export async function saveSessionEntries(entries: CatalogueEntry[], clip?: StoredClip): Promise<void> {
  for (const e of entries) {
    const v = validateCatalogueEntry(e);
    if (!v.ok) throw new Error(`Entry ${e.id} is not valid: ${v.errors.join(", ")}`);
  }
  await tx([ENTRIES, CLIPS], "readwrite", (t) => {
    const es = t.objectStore(ENTRIES);
    for (const e of entries) es.put(e);
    if (clip) t.objectStore(CLIPS).put(clip);
  });
}

export async function removeSessionEntry(id: string): Promise<void> {
  await tx([ENTRIES], "readwrite", (t) => {
    t.objectStore(ENTRIES).delete(id);
  });
}

export async function getClip(id: string): Promise<StoredClip | undefined> {
  return tx<StoredClip>([CLIPS], "readonly", (t) => t.objectStore(CLIPS).get(id));
}

/** Playable URL for an entry's clip: a published path, or an object URL for a session clip. */
export async function clipUrl(clipPath: string): Promise<string | null> {
  if (!clipPath.startsWith(SESSION_PREFIX)) return clipPath;
  const clip = await getClip(clipPath.slice(SESSION_PREFIX.length));
  return clip ? URL.createObjectURL(clip.blob) : null;
}

/**
 * Merged index for publishing: published entries plus session entries, with session
 * clip paths rewritten to /catalogue/clips/<file>. Returns the clip files to copy.
 */
export async function buildPublishIndex(published: CatalogueEntry[], session: CatalogueEntry[]): Promise<{ doc: PublishedIndex; clipsToCopy: string[] }> {
  const clipsToCopy = new Set<string>();
  const rewritten: CatalogueEntry[] = [];
  for (const e of session) {
    if (e.clipPath.startsWith(SESSION_PREFIX)) {
      const clip = await getClip(e.clipPath.slice(SESSION_PREFIX.length));
      if (!clip) throw new Error(`The clip for ${e.id} is missing from this browser.`);
      clipsToCopy.add(clip.fileName);
      rewritten.push({ ...e, clipPath: CLIPS_BASE + clip.fileName });
    } else rewritten.push(e);
  }
  return { doc: mergeIndex(published, rewritten), clipsToCopy: [...clipsToCopy] };
}

/** Pure: session entries replace published entries with the same id. */
export function mergeIndex(published: CatalogueEntry[], session: CatalogueEntry[], now = new Date()): PublishedIndex {
  const byId = new Map<string, CatalogueEntry>();
  for (const e of published) byId.set(e.id, e);
  for (const e of session) byId.set(e.id, e);
  return { version: 1, generatedAt: now.toISOString(), entries: [...byId.values()] };
}
