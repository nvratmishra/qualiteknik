// Stand-in for Supabase Storage during local tests only. Answers nothing unless FLEET_TEST_STORAGE_DIR is set.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, normalize } from "node:path";
import { CORS, preflight } from "@/lib/fleet/server";

export const OPTIONS = preflight;

function where(req: Request) {
  const root = process.env.FLEET_TEST_STORAGE_DIR;
  const p = new URL(req.url).searchParams.get("path") ?? "";
  if (!root || p.includes("..")) return null;
  return normalize(join(root, p));
}

export async function PUT(req: Request) {
  const f = where(req);
  if (!f) return new Response("not found", { status: 404 });
  await mkdir(dirname(f), { recursive: true });
  await writeFile(f, new Uint8Array(await req.arrayBuffer()));
  return new Response(JSON.stringify({ Key: f }), { headers: CORS });
}

export async function GET(req: Request) {
  const f = where(req);
  if (!f) return new Response("not found", { status: 404 });
  return new Response(await readFile(f), { headers: { ...CORS, "Content-Type": "application/zip" } });
}
