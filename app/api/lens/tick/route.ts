// News Lens update alerts: the laptop pipeline calls this after each two-hourly update goes live.
// Open to anyone on purpose: it only reads the site's own live.json and handles each update once (lens_updates),
// so extra calls do nothing.
import { runTick } from "@/lib/lens/updates";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const origin = process.env.LENS_SITE_ORIGIN || "https://www.qualiteknik.site";
    return Response.json(await runTick(origin), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
