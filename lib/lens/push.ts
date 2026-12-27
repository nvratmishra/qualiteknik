/**
 * News Lens: what the daily job (daily.ts) and the update alerts (updates.ts) share: the push keys, matching a
 * phone's follows to a story, sending one alert, and reading the latest update (live.json) from the site.
 */
import webpush from "web-push";

export const VAPID_PUBLIC_KEY = "BFKgjk5vq_qf2Cu_cluqpoTqSYIcILA51uaTXB9W0sbekGzTF7mn9AFupvnML9otNJSbVWwlkbOFaUwTAcUdIhk";

export interface Article { country: string; region: string }
export interface Delta { new: boolean; articles: number; outlets: number; countries: string[]; rewritten: boolean; big: boolean; reason: string }
export interface Story { sid: string; title: string; involved: string[]; articles: Article[]; topic?: string; rank?: number; outlets?: number; delta?: Delta }
export interface Live { kind: "live"; update: string; updated: string; stories: Story[] }
export interface Message { title: string; body: string; url: string; tag: string }
export interface Sub { endpoint: string; p256dh: string; auth: string }

/* Matching follows to stories: the same rules as the app (lib.ts storyMatches). A follow is a country ("Iran"),
   a region ("Middle East") or a topic ("topic:Tech"). */
const NAME: Record<string, string> = { US: "United States", UK: "United Kingdom" };
const CODE: Record<string, string> = Object.fromEntries(Object.entries(NAME).map(([k, v]) => [v, k]));
const canon = (c: string) => CODE[c] || c;
const cname = (c: string) => NAME[c] || c;
// same list as REGION_ORDER in news-lens/src/lib.ts
const REGIONS = ["East Asia", "Middle East", "North America", "Russia and Eastern Europe", "South Asia", "UK and Ireland", "Western Europe",
  "Latin America", "Africa", "Southeast Asia", "Oceania", "Central Asia"];
export function storyMatches(s: Story, follows: string[]): string | null {
  for (const f of follows) {
    if (f.startsWith("topic:")) {
      if (s.topic && s.topic === f.slice(6)) return s.topic;
      continue;
    }
    if ((s.involved || []).some((k) => canon(k) === canon(f))) return cname(f);
    if (REGIONS.includes(f) && s.articles.filter((a) => a.region === f).length * 4 >= s.articles.length) return f;
    if (new RegExp(`\\b${cname(f).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(s.title)) return cname(f);
  }
  return null;
}

/** Turns on sending; false when the private key isn't set in Vercel. */
export function setupPush(): boolean {
  const key = process.env.LENS_VAPID_PRIVATE_KEY;
  if (!key) return false;
  webpush.setVapidDetails(process.env.LENS_VAPID_SUBJECT || "mailto:anuvratmishra1@gmail.com", VAPID_PUBLIC_KEY, key);
  return true;
}

/** Sends one alert. "gone" means the phone unsubscribed (the caller deletes it); "failed" is anything else. */
export async function sendAlert(sub: Sub, msg: Message, ttlHours = 6): Promise<"sent" | "gone" | "failed"> {
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(msg),
      { TTL: ttlHours * 3600, urgency: "normal" });
    return "sent";
  } catch (err) {
    const code = (err as { statusCode?: number }).statusCode;
    return code === 404 || code === 410 ? "gone" : "failed";
  }
}

/** The latest two-hourly update, or null when the site has none yet. */
export async function fetchLive(origin: string): Promise<Live | null> {
  const r = await fetch(`${origin}/news/live.json`, { cache: "no-store" }).catch(() => null);
  if (!r || !r.ok || !(r.headers.get("content-type") || "").includes("json")) return null;
  const live = (await r.json()) as Live;
  return live && typeof live.update === "string" && Array.isArray(live.stories) ? live : null;
}

/** The hour (0 to 23) on a phone's own clock; Vancouver when its time zone is unknown. */
export function localHour(tz: string | null | undefined, at = new Date()): number {
  for (const zone of [tz || "", "America/Vancouver"]) {
    if (!zone) continue;
    try {
      return Number(new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", hourCycle: "h23" }).format(at));
    } catch { /* not a real time zone: try the next */ }
  }
  return at.getUTCHours();
}
