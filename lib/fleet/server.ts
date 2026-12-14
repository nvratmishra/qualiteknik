/**
 * Pothole fleet: shared server pieces (database, storage, access checks).
 *
 * Settings (Vercel > Project > Settings > Environment Variables):
 *   SUPABASE_URL          https://<project>.supabase.co   (Canada Central project)
 *   SUPABASE_SECRET_KEY   the project's secret key (storage)
 *   SUPABASE_DB_URL       the pooler connection string, transaction mode (port 6543)
 *   FLEET_ENROL_CODE      the code a driver types once to join a phone to the fleet
 *   FLEET_VIEW_CODE       the code a reviewer types to open the merged fleet data
 * Functions run in Montréal (vercel.json regions: yul1) so data stays in Canada.
 */
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export const BUCKET = "fleet";

/* Database --------------------------------------------------------- */

let sqlClient: ReturnType<typeof postgres> | null = null;
export function db() {
  if (!sqlClient) {
    const url = process.env.SUPABASE_DB_URL;
    if (!url) throw new HttpError(503, "The fleet database is not set up yet.");
    sqlClient = postgres(url, {
      prepare: false, // the Supabase pooler in transaction mode
      max: 3,
      max_pipeline: 1,
      idle_timeout: 20,
      query_timeout: 60,
    });
  }
  return sqlClient;
}

/* Storage ---------------------------------------------------------- */

export interface Store {
  put(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(path: string): Promise<Uint8Array>;
  signedUpload(path: string): Promise<{ url: string; token: string }>;
  signedDownload(path: string, seconds: number): Promise<string>;
}

class SupabaseStore implements Store {
  private client = createClient(must("SUPABASE_URL"), must("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  private b = () => this.client.storage.from(BUCKET);
  async put(path: string, bytes: Uint8Array, contentType: string) {
    const { error } = await this.b().upload(path, bytes, { contentType, upsert: true });
    if (error) throw new Error(`storage upload ${path}: ${error.message}`);
  }
  async get(path: string) {
    const { data, error } = await this.b().download(path);
    if (error || !data) throw new Error(`storage download ${path}: ${error?.message ?? "missing"}`);
    return new Uint8Array(await data.arrayBuffer());
  }
  async signedUpload(path: string) {
    const { data, error } = await this.b().createSignedUploadUrl(path, { upsert: true });
    if (error || !data) throw new Error(`signed upload ${path}: ${error?.message}`);
    return { url: data.signedUrl, token: data.token };
  }
  async signedDownload(path: string, seconds: number) {
    const { data, error } = await this.b().createSignedUrl(path, seconds);
    if (error || !data) throw new Error(`signed download ${path}: ${error?.message}`);
    return data.signedUrl;
  }
}

/** Local folder in place of Supabase Storage, for tests only (FLEET_TEST_STORAGE_DIR). */
class FolderStore implements Store {
  constructor(private root: string, private base: string) {}
  async put(path: string, bytes: Uint8Array) {
    await mkdir(dirname(join(this.root, path)), { recursive: true });
    await writeFile(join(this.root, path), bytes);
  }
  async get(path: string) {
    return new Uint8Array(await readFile(join(this.root, path)));
  }
  async signedUpload(path: string) {
    return { url: `${this.base}/api/fleet/test-storage?path=${encodeURIComponent(path)}`, token: "test" };
  }
  async signedDownload(path: string) {
    return `${this.base}/api/fleet/test-storage?path=${encodeURIComponent(path)}`;
  }
}

let storeInstance: Store | null = null;
export function store(): Store {
  if (!storeInstance) {
    const dir = process.env.FLEET_TEST_STORAGE_DIR;
    storeInstance = dir ? new FolderStore(dir, process.env.FLEET_TEST_BASE_URL ?? "") : new SupabaseStore();
  }
  return storeInstance;
}

/* Access ----------------------------------------------------------- */

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function must(name: string) {
  const v = process.env[name];
  if (!v) throw new HttpError(503, `The fleet is not set up yet (${name} missing).`);
  return v;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

function sameText(a: string, b: string) {
  const x = Buffer.from(sha(a));
  const y = Buffer.from(sha(b));
  return timingSafeEqual(x, y);
}

export function checkCode(given: unknown, envName: "FLEET_ENROL_CODE" | "FLEET_VIEW_CODE") {
  const want = must(envName);
  if (typeof given !== "string" || !sameText(given.trim(), want)) throw new HttpError(403, "That code is not right.");
}

export function newDevice() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(5);
  const id = "P" + Array.from(bytes, (b) => abc[b % abc.length]).join("");
  const token = randomBytes(32).toString("base64url");
  return { id, token, tokenHash: sha(token) };
}

/** "Authorization: Bearer <phone code>.<token>" -> the phone's code. */
export async function deviceFrom(req: Request): Promise<string> {
  const m = /^Bearer ([A-Z0-9]{6})\.([A-Za-z0-9_-]{20,})$/.exec(req.headers.get("authorization") ?? "");
  if (!m) throw new HttpError(401, "This phone has not joined the fleet.");
  const [, id, token] = m;
  const rows = await db()`select token_hash, disabled from fleet_devices where id = ${id}`;
  if (!rows.length || rows[0].disabled || !sameText(sha(token), rows[0].token_hash)) {
    throw new HttpError(401, "This phone is not recognised by the fleet.");
  }
  await db()`update fleet_devices set last_seen = now() where id = ${id}`;
  return id;
}

/* Responses -------------------------------------------------------- */

// The Android app runs from its own origin, so the API answers any origin.
// Nothing here uses cookies: every call carries its own code or token.
export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
};

export const preflight = () => new Response(null, { status: 204, headers: CORS });

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { ...CORS, "Cache-Control": "no-store" } });
}

export function handle(fn: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    try {
      return await fn(req);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error("fleet error", err);
      return json({ error: "Something went wrong on the server." }, 500);
    }
  };
}

export async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? b : {};
  } catch {
    return {};
  }
}
