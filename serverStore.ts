import fs from 'fs';
import path from 'path';

/**
 * Small write-through store for server-side state (channel inbox, public site,
 * team inbox queue).
 *
 * - Reads are synchronous and served from memory, so existing call sites keep working.
 * - With Firestore available (Cloud Run, or any host where FIREBASE_SERVICE_ACCOUNT_JSON / Google credentials are set) every
 *   write is saved to the `serverStores` collection, so data survives restarts
 *   and redeploys and is the same no matter which device is asking.
 * - Without credentials (local dev) it falls back to JSON files under ./data.
 *
 * Values are saved as JSON text split into chunks, because one Firestore
 * document is limited to 1 MiB. Run a single server instance (Cloud Run
 * --max-instances=1) so the in-memory copy is always the latest one.
 */

const CHUNK_CHARS = 700_000;
const COLLECTION = 'serverStores';

interface FirestoreLike {
  collection(name: string): {
    doc(id: string): {
      get(): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>;
      set(data: Record<string, unknown>): Promise<unknown>;
      delete(): Promise<unknown>;
    };
  };
}

const cache = new Map<string, unknown>();
const pending = new Map<string, NodeJS.Timeout>();
let firestore: FirestoreLike | null = null;
let dataDir = '';
let lastChunkCount = new Map<string, number>();

function filePath(key: string): string {
  const safe = key.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.resolve(dataDir, `${safe}.json`);
}

/** Parse FIREBASE_SERVICE_ACCOUNT_JSON (raw JSON or base64 of it). Never logs the key. */
export function parseServiceAccountEnv(raw: string | undefined): Record<string, unknown> | null {
  const text = (raw || '').trim();
  if (!text) return null;
  const candidates = [text];
  try {
    candidates.push(Buffer.from(text, 'base64').toString('utf8'));
  } catch {
    // not base64, ignore
  }
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && parsed.private_key && parsed.client_email) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // try next form
    }
  }
  console.warn('[serverStore] FIREBASE_SERVICE_ACCOUNT_JSON is set but is not a valid service-account key.');
  return null;
}

function readServiceAccountCredential(cert: (key: any) => unknown) {
  const key = parseServiceAccountEnv(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  return key ? (cert(key) as any) : null;
}

export function storeBackend(): 'firestore' | 'file' {
  return firestore ? 'firestore' : 'file';
}

export async function initServerStore(options: {
  dataDir: string;
  keys: string[];
  projectId?: string;
  databaseId?: string;
}): Promise<void> {
  dataDir = options.dataDir;

  // Only try Firestore where Google credentials exist (Cloud Run / App Hosting set
  // K_SERVICE; elsewhere set GOOGLE_APPLICATION_CREDENTIALS or SERVER_STORE=firestore).
  // The Google client throws an uncatchable error when no credentials are found.
  const hasCredentials = Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      process.env.K_SERVICE ||
      process.env.FIRESTORE_EMULATOR_HOST ||
      process.env.SERVER_STORE === 'firestore'
  );
  const wantFirestore =
    process.env.SERVER_STORE !== 'file' && Boolean(options.projectId) && hasCredentials;
  if (wantFirestore) {
    try {
      const { initializeApp, getApps, cert } = await import('firebase-admin/app');
      const { getFirestore } = await import('firebase-admin/firestore');
      // Hosts without Google credentials built in (Render, Railway, ...) pass the
      // service-account key as one environment variable, plain JSON or base64.
      const credential = readServiceAccountCredential(cert);
      const app =
        getApps()[0] ??
        initializeApp(
          credential
            ? { credential, projectId: options.projectId }
            : { projectId: options.projectId }
        );
      const db = options.databaseId ? getFirestore(app, options.databaseId) : getFirestore(app);
      // Probe once so a missing credential fails now and we fall back cleanly.
      await Promise.race([
        db.collection(COLLECTION).doc('_probe').get(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore probe timed out')), 8000)),
      ]);
      firestore = db as unknown as FirestoreLike;
    } catch (err) {
      firestore = null;
      console.warn(
        '[serverStore] Firestore unavailable, using local JSON files instead:',
        err instanceof Error ? err.message : err
      );
    }
  }

  for (const key of options.keys) {
    try {
      if (firestore) {
        const meta = await firestore.collection(COLLECTION).doc(key).get();
        if (meta.exists) {
          const count = Number(meta.data()?.chunks || 0);
          let text = '';
          for (let i = 0; i < count; i += 1) {
            const part = await firestore.collection(COLLECTION).doc(`${key}__${i}`).get();
            text += String(part.data()?.text || '');
          }
          lastChunkCount.set(key, count);
          if (text) cache.set(key, JSON.parse(text));
        }
      } else if (fs.existsSync(filePath(key))) {
        cache.set(key, JSON.parse(fs.readFileSync(filePath(key), 'utf8')));
      }
    } catch (err) {
      console.warn(`[serverStore] Could not load "${key}":`, err instanceof Error ? err.message : err);
    }
  }
  console.log(`[serverStore] backend: ${storeBackend()}`);
}

export function getStored<T>(key: string): T | undefined {
  const value = cache.get(key);
  return value === undefined ? undefined : (structuredClone(value) as T);
}

async function flushToFirestore(key: string): Promise<void> {
  if (!firestore) return;
  const text = JSON.stringify(cache.get(key) ?? null);
  const parts: string[] = [];
  for (let i = 0; i < text.length; i += CHUNK_CHARS) parts.push(text.slice(i, i + CHUNK_CHARS));
  if (parts.length === 0) parts.push('');
  for (let i = 0; i < parts.length; i += 1) {
    await firestore.collection(COLLECTION).doc(`${key}__${i}`).set({ text: parts[i] });
  }
  await firestore.collection(COLLECTION).doc(key).set({ chunks: parts.length, updatedAt: new Date().toISOString() });
  const previous = lastChunkCount.get(key) || 0;
  for (let i = parts.length; i < previous; i += 1) {
    await firestore.collection(COLLECTION).doc(`${key}__${i}`).delete();
  }
  lastChunkCount.set(key, parts.length);
}

export function setStored(key: string, value: unknown): void {
  cache.set(key, structuredClone(value));

  if (!firestore) {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(filePath(key), JSON.stringify(value, null, 2), 'utf8');
    return;
  }

  // Debounce bursts of writes (e.g. several chat messages in a second).
  const existing = pending.get(key);
  if (existing) clearTimeout(existing);
  pending.set(
    key,
    setTimeout(() => {
      pending.delete(key);
      flushToFirestore(key).catch((err) =>
        console.error(`[serverStore] Failed to save "${key}":`, err instanceof Error ? err.message : err)
      );
    }, 400)
  );
}

/** Save anything still waiting (call on shutdown). */
export async function flushServerStore(): Promise<void> {
  for (const [key, timer] of pending) {
    clearTimeout(timer);
    pending.delete(key);
    await flushToFirestore(key).catch(() => undefined);
  }
}
