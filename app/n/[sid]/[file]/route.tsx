// News Lens share pictures: /n/s4303/card.png (1200 x 630, link previews) and /n/s4303/post.png (1080 x 1350, for
// posting). Drawn on request from the latest update; see lib/lens/share.tsx.
import { findStory, renderCard, SID, type CardKind } from "@/lib/lens/share";

export const dynamic = "force-dynamic";

const KINDS: Record<string, CardKind> = { "card.png": "card", "post.png": "post" };

export async function GET(req: Request, { params }: { params: Promise<{ sid: string; file: string }> }) {
  const { sid, file } = await params;
  const kind = KINDS[file];
  if (!kind || !SID.test(sid)) return new Response("Not found", { status: 404 });
  const f = await findStory(new URL(req.url).origin, sid).catch(() => null);
  return renderCard(kind, f);
}
