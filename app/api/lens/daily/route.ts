// News Lens daily job: archive the edition, re-score early games, send the day's alerts.
// Vercel Cron calls this once a day (vercel.json); the laptop pipeline may also call it right after publishing.
import { timingSafeEqual } from "node:crypto";
import { runDaily } from "@/lib/lens/daily";

export const maxDuration = 300;

function allowed(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") || "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

export async function GET(req: Request) {
  if (!process.env.CRON_SECRET) return Response.json({ error: "Set CRON_SECRET in Vercel to switch the daily job on." }, { status: 503 });
  if (!allowed(req)) return Response.json({ error: "Not allowed." }, { status: 401 });
  try {
    // Read the edition from the production site, wherever the job runs.
    const origin = process.env.LENS_SITE_ORIGIN || "https://www.qualiteknik.site";
    return Response.json(await runDaily(origin));
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
