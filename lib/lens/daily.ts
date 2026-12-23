/**
 * News Lens: the once-a-day server job (Vercel Cron calls /api/lens/daily after the morning edition lands).
 *
 *  1. Saves a copy of the edition in Supabase (lens_editions): the members' archive, and the answers that
 *     the database uses to score games (lens_rescore re-checks games played before the copy arrived).
 *  2. Sends each phone that allowed alerts at most one alert a day: a story about a place or topic it follows
 *     (from the latest two-hourly update when there is one), or else the game reminder (only to readers who haven't
 *     played it yet), or else, for a reading streak that's still going, a nudge to keep it. When a reading streak
 *     is going (3 stories a day; the app sends it with the alert settings), the alert says so.
 *     Alerts for big updates during the day are sent by updates.ts (/api/lens/tick).
 *
 * Settings (Vercel > Project > Settings > Environment Variables):
 *   SUPABASE_DB_URL          already set for the pothole fleet (same Supabase project)
 *   CRON_SECRET              any long random text; Vercel Cron sends it, nobody else can run the job
 *   LENS_VAPID_PRIVATE_KEY   the private half of the push key pair (the public half is in the app)
 *   LENS_VAPID_SUBJECT       optional, e.g. mailto:anuvratmishra1@gmail.com
 */
import { db } from "@/lib/fleet/server";
import { fetchLive, sendAlert, setupPush, storyMatches, type Story } from "@/lib/lens/push";

export { VAPID_PUBLIC_KEY } from "@/lib/lens/push";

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

const vancouverToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Vancouver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** A date (YYYY-MM-DD) on a phone's own calendar; Vancouver when its time zone is unknown. */
function phoneDay(tz: string | null | undefined, at: Date): string {
  for (const zone of [tz || "", "America/Vancouver"]) {
    if (!zone) continue;
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at); }
    catch { /* not a real time zone: try the next */ }
  }
  return at.toISOString().slice(0, 10);
}

/** A reading streak still going this morning: its length when the last day that counted was yesterday (on the
 *  phone's calendar), else 0. The app sends { n, last } with the alert settings each time a day counts. */
export function liveStreak(read: { n?: number; last?: string } | undefined, tz: string | null | undefined, now = new Date()): number {
  if (!read || !read.n || !read.last) return 0;
  return read.last === phoneDay(tz, new Date(now.getTime() - 864e5)) ? Math.min(read.n, 3650) : 0;
}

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
  const on = setupPush();
  const out = { run: e.run, saved, rescored, fresh, sent: 0, removed: 0, failed: 0, skipped: 0, push: on ? "on" : "off (no LENS_VAPID_PRIVATE_KEY)" };
  if (!fresh || !on) return out;

  // Stories about followed places and topics come from the latest two-hourly update when there is one (fresher).
  const live = await fetchLive(origin).catch(() => null);
  const pool = live && live.stories.length ? live.stories : e.stories;
  const subs = await sql`select p.endpoint, p.p256dh, p.auth, p.user_id, p.prefs, p.follows, p.tz,
      exists (select 1 from lens_plays pl where pl.user_id = p.user_id and pl.run = ${e.run}) as played
    from lens_push p where p.last_daily is distinct from ${today}::date and p.failures < 5`;
  const byCoverage = pool.slice().sort((a, b) => b.articles.length - a.articles.length);

  for (const s of subs) {
    const prefs = (s.prefs || {}) as { split?: boolean; reminder?: boolean; read?: { n?: number; last?: string } };
    const follows = (s.follows || []) as string[];
    const streak = liveStreak(prefs.read, s.tz as string | null);
    const keep = streak >= 2 ? `Read 3 stories today to make your reading streak ${streak + 1} days.` : "";
    let msg: { title: string; body: string; url: string; tag: string } | null = null;
    if (prefs.split !== false && follows.length) {
      for (const st of byCoverage) {
        const m = storyMatches(st, follows);
        if (m) { msg = { title: `${m}: how the world told it`, body: keep ? `${st.title}\n${keep}` : st.title, url: `/lens#/story/${st.sid}`, tag: `story-${e.run}` }; break; }
      }
    }
    if (!msg && prefs.reminder !== false && (e.rounds || []).length && !s.played) {
      msg = { title: "Today's game is ready", body: `Five real headlines, source hidden. Ed is tapping his pen.${keep ? ` ${keep}` : ""}`, url: "/lens#/play", tag: `game-${e.run}` };
    }
    if (!msg && prefs.reminder !== false && streak >= 2 && pool.length) {
      msg = { title: `Your reading streak: ${streak} days`, body: `${keep} Top story right now: ${pool[0].title}`, url: "/lens#/", tag: `read-${today}` };
    }
    if (!msg) { out.skipped++; continue; }
    const res = await sendAlert(s as never, msg, 6);
    if (res === "sent") {
      await sql`update lens_push set last_daily = ${today}::date, failures = 0 where endpoint = ${s.endpoint}`;
      out.sent++;
    } else if (res === "gone") {
      await sql`delete from lens_push where endpoint = ${s.endpoint}`;
      out.removed++;
    } else {
      await sql`update lens_push set failures = failures + 1 where endpoint = ${s.endpoint}`;
      out.failed++;
    }
  }
  return out;
}
