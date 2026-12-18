/**
 * News Lens: the once-a-day server job (Vercel Cron calls /api/lens/daily after the morning edition lands).
 *
 *  1. Saves a copy of the edition in Supabase (lens_editions): the members' archive, and the answers that
 *     the database uses to score games (lens_rescore re-checks games played before the copy arrived).
 *  2. Sends each phone that allowed alerts at most one alert a day: a story about a place it follows,
 *     or else the game reminder (only to readers who haven't played it yet).
 *
 * Settings (Vercel > Project > Settings > Environment Variables):
 *   SUPABASE_DB_URL          already set for the pothole fleet (same Supabase project)
 *   CRON_SECRET              any long random text; Vercel Cron sends it, nobody else can run the job
 *   LENS_VAPID_PRIVATE_KEY   the private half of the push key pair (the public half is in the app)
 *   LENS_VAPID_SUBJECT       optional, e.g. mailto:anuvratmishra1@gmail.com
 */
import webpush from "web-push";
import { db } from "@/lib/fleet/server";

export const VAPID_PUBLIC_KEY = "BFKgjk5vq_qf2Cu_cluqpoTqSYIcILA51uaTXB9W0sbekGzTF7mn9AFupvnML9otNJSbVWwlkbOFaUwTAcUdIhk";

interface Article { country: string; region: string }
interface Story { sid: string; title: string; involved: string[]; articles: Article[] }
interface Edition { run: string; stories: Story[]; rounds: unknown[] }

/** Pulls `const DATA = {...}` out of the published game page without running any of its code. */
export function extractData(html: string): unknown {
  const at = html.indexOf("const DATA = ");
  if (at < 0) throw new Error("No edition found in the page.");
  const start = html.indexOf("{", at);
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}") { depth--; if (depth === 0) return JSON.parse(html.slice(start, i + 1)); }
  }
  throw new Error("The edition in the page is cut short.");
}

export async function fetchEdition(origin: string): Promise<Edition> {
  const j = await fetch(`${origin}/news/edition.json`, { cache: "no-store" }).catch(() => null);
  if (j && j.ok && (j.headers.get("content-type") || "").includes("json")) return (await j.json()) as Edition;
  const r = await fetch(`${origin}/news/index.html`, { cache: "no-store" });
  if (!r.ok) throw new Error(`The edition did not load (${r.status}).`);
  return extractData(await r.text()) as Edition;
}

/* Matching follows to stories: the same rules as the app (lib.ts storyMatches). */
const NAME: Record<string, string> = { US: "United States", UK: "United Kingdom" };
const CODE: Record<string, string> = Object.fromEntries(Object.entries(NAME).map(([k, v]) => [v, k]));
const canon = (c: string) => CODE[c] || c;
const cname = (c: string) => NAME[c] || c;
const REGIONS = ["East Asia", "Middle East", "North America", "Russia and Eastern Europe", "South Asia", "UK and Ireland", "Western Europe"];
function storyMatches(s: Story, follows: string[]): string | null {
  for (const f of follows) {
    if (s.involved.some((k) => canon(k) === canon(f))) return cname(f);
    if (REGIONS.includes(f) && s.articles.filter((a) => a.region === f).length * 4 >= s.articles.length) return f;
    if (new RegExp(`\\b${cname(f).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(s.title)) return cname(f);
  }
  return null;
}

const vancouverToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Vancouver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

export async function runDaily(origin: string) {
  const sql = db();
  const e = await fetchEdition(origin);
  if (!e || typeof e.run !== "string" || !Array.isArray(e.stories)) throw new Error("That edition is not readable.");
  const day = e.run.slice(0, 10);

  // 1. The archive copy (empty editions are never saved: they would only clutter the archive).
  let saved = false, rescored = 0;
  if (e.stories.length > 0) {
    const ins = await sql`insert into lens_editions (run, day, stories, rounds, data)
      values (${e.run}, ${day}, ${e.stories.length}, ${(e.rounds || []).length}, ${sql.json(e as never)})
      on conflict (run) do nothing returning run`;
    saved = ins.length > 0;
    const [r] = await sql`select lens_rescore(${e.run}) as n`;
    rescored = Number(r?.n || 0);
  }

  // 2. Alerts: only for a fresh edition (today's or yesterday's), at most one a day per phone.
  const today = vancouverToday();
  const fresh = e.stories.length > 0 && (Date.parse(today) - Date.parse(day)) / 864e5 <= 1;
  const key = process.env.LENS_VAPID_PRIVATE_KEY;
  const out = { run: e.run, saved, rescored, fresh, sent: 0, removed: 0, failed: 0, skipped: 0, push: key ? "on" : "off (no LENS_VAPID_PRIVATE_KEY)" };
  if (!fresh || !key) return out;
  webpush.setVapidDetails(process.env.LENS_VAPID_SUBJECT || "mailto:anuvratmishra1@gmail.com", VAPID_PUBLIC_KEY, key);

  const subs = await sql`select p.endpoint, p.p256dh, p.auth, p.user_id, p.prefs, p.follows,
      exists (select 1 from lens_plays pl where pl.user_id = p.user_id and pl.run = ${e.run}) as played
    from lens_push p where p.last_daily is distinct from ${today}::date and p.failures < 5`;
  const byCoverage = e.stories.slice().sort((a, b) => b.articles.length - a.articles.length);

  for (const s of subs) {
    const prefs = (s.prefs || {}) as { split?: boolean; reminder?: boolean };
    const follows = (s.follows || []) as string[];
    let msg: { title: string; body: string; url: string; tag: string } | null = null;
    if (prefs.split !== false && follows.length) {
      for (const st of byCoverage) {
        const m = storyMatches(st, follows);
        if (m) { msg = { title: `${m}: how the world told it`, body: st.title, url: `/lens#/story/${st.sid}`, tag: `story-${e.run}` }; break; }
      }
    }
    if (!msg && prefs.reminder !== false && (e.rounds || []).length && !s.played) {
      msg = { title: "Today's game is ready", body: "Five real headlines, source hidden. Ed is tapping his pen.", url: "/lens#/play", tag: `game-${e.run}` };
    }
    if (!msg) { out.skipped++; continue; }
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 6 * 3600, urgency: "normal" });
      await sql`update lens_push set last_daily = ${today}::date, failures = 0 where endpoint = ${s.endpoint}`;
      out.sent++;
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) { await sql`delete from lens_push where endpoint = ${s.endpoint}`; out.removed++; }
      else { await sql`update lens_push set failures = failures + 1 where endpoint = ${s.endpoint}`; out.failed++; }
    }
  }
  return out;
}
