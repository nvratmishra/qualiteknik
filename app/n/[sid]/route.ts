// News Lens share link: /n/s4303 opens story s4303 in the app (/lens#/story/s4303). Link previews (WhatsApp,
// iMessage, X, Facebook, Slack…) don't run scripts: they read the tags below and show the story's card.png.
import { describe, findStory, SID, TAGLINE } from "@/lib/lens/share";

export const dynamic = "force-dynamic";

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function GET(req: Request, { params }: { params: Promise<{ sid: string }> }) {
  const { sid } = await params;
  const origin = new URL(req.url).origin;
  if (!SID.test(sid)) return Response.redirect(`${origin}/lens`, 302);
  const f = await findStory(origin, sid).catch(() => null);
  const app = `/lens#/story/${sid}`;
  const title = f ? f.s.title : "News Lens";
  const desc = f ? describe(f.s) : `${TAGLINE} See how news sources around the world covered today's top stories.`;
  const img = `${origin}/n/${sid}/card.png${f?.update ? `?v=${encodeURIComponent(f.update)}` : ""}`;
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · News Lens</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="News Lens">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${origin}/n/${sid}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(f ? `How the world's press covered: ${f.s.title}` : "News Lens")}">
<meta name="twitter:card" content="summary_large_image">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#B9F2E4">
<link rel="canonical" href="${origin}/n/${sid}">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#B9F2E4;color:#1C1259;font:600 18px/1.4 system-ui,sans-serif}a{color:inherit}</style>
</head><body>
<p><a href="${app}">Open this story on News Lens</a></p>
<script>location.replace(${JSON.stringify(app)});</script>
</body></html>`;
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": f ? "public, max-age=300, s-maxage=600, stale-while-revalidate=3600" : "public, max-age=60, s-maxage=60" },
  });
}
