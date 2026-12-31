import type { Article, Edition, GameState, ReadRec, Round, Story } from "./types";

/* Words and labels, carried over from the News Lens page ------------------------------------ */

export const NAME: Record<string, string> = { US: "United States", UK: "United Kingdom" };
export const OWNER: Record<string, string> = { state: "state-run", public: "public broadcaster", private: "privately owned", nonprofit: "nonprofit" };
export const LEAN: Record<string, string> = { left: "left-leaning", "centre-left": "centre-left", centre: "centre", "centre-right": "centre-right", right: "right-leaning" };
export const SHORT: Record<string, string> = {
  "South China Morning Post": "SCMP", "Al Jazeera English": "Al Jazeera", "Asharq Al-Awsat English": "Asharq Al-Awsat",
  "New York Post": "NY Post", "New York Times": "NY Times", "Washington Post": "Wash. Post", "Washington Examiner": "Wash. Examiner",
  "Wall Street Journal": "WSJ", "Hindustan Times": "Hindustan Times", "Financial Times": "FT",
};
/** New regions (27 Dec 2026) are added at the end so the others keep their colours (--r1 to --r12 in styles.css). */
export const REGION_ORDER = ["East Asia", "Middle East", "North America", "Russia and Eastern Europe", "South Asia", "UK and Ireland", "Western Europe",
  "Latin America", "Africa", "Southeast Asia", "Oceania", "Central Asia"];
export const SECTION: Record<string, string> = {
  "what happened": "The gist", "where coverage splits": "Where they disagree", "loaded words": "Same thing, different words",
  "mentioned by some, not others": "Only some mentioned",
};
export const SANCTION_NOTE = "Russian state media, under sanctions in the EU and Canada. Quoted for comparison, not linked.";

export const cname = (c: string) => NAME[c] || c;
/** One spelling per country: the data says "US" for outlets but "United States" for the parties to a story. */
const CODE: Record<string, string> = Object.fromEntries(Object.entries(NAME).map(([k, v]) => [v, k]));
export const canon = (c: string) => CODE[c] || c;
export const the = (c: string) => (/^United/.test(cname(c)) ? "the " : "") + cname(c);
export const kind = (o: { owner: string; lean?: string }) => (OWNER[o.owner] || o.owner) + (o.lean ? " · " + (LEAN[o.lean] || o.lean) : "");
export const pct = (x: number, n: number) => Math.round((100 * x) / Math.max(1, n));
export const signed = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);
export const safeUrl = (u?: string) => (/^https?:\/\//i.test(u || "") ? (u as string) : "");
export const regionColor = (k: string) => `var(--r${REGION_ORDER.indexOf(k) + 1})`;
export const accent = (i: number) => `var(--a${(i % 5) + 1})`;

/* Lenses: four ways to sort the outlets that covered a story ---------------------------------- */

export interface Lens {
  label: string;
  key: (a: Article) => string;
  order: string[];
  names: Record<string, string>;
  short?: Record<string, string>;
  color: (k: string) => string;
  explain: (s: Story) => string;
}

export const LENSES: Record<string, Lens> = {
  closeness: {
    label: "At stake?", key: (a) => a.closeness || "outside", order: ["state", "involved", "outside"],
    names: { state: "Government media of a country involved", involved: "Other news sources from a country involved", outside: "News sources with no direct stake" },
    short: { state: "Gov't media, involved", involved: "Involved country", outside: "No direct stake" },
    color: (k) => `var(--c-${k})`,
    explain: (s) => (s.involved.length
      ? `Is the news source's own country part of this story? Countries involved, worked out from the coverage: ${s.involved.join(", ")}.`
      : "No country stands out as a party to this story, so every news source counts as outside it."),
  },
  owner: {
    label: "Owners",
    key: (a) => a.parent_kind || ({ state: "Government", public: "Public broadcaster", nonprofit: "Nonprofit or trust" } as Record<string, string>)[a.owner] || "Not disclosed",
    order: ["Government", "Public broadcaster", "Media group", "Listed company", "Family-owned", "Individual owner", "Investment firm", "Staff-owned", "Nonprofit or trust", "Not disclosed"],
    names: {},
    color: (k) => ({
      Government: "var(--o-state)", "Public broadcaster": "var(--o-public)", "Media group": "var(--o-private)", "Listed company": "#2a78d6",
      "Family-owned": "var(--r4)", "Individual owner": "var(--r5)", "Investment firm": "#a8552f", "Staff-owned": "#4f7f2a",
      "Nonprofit or trust": "#2fa3b5", "Not disclosed": "var(--l-none)",
    } as Record<string, string>)[k] || "var(--l-none)",
    explain: () => "What kind of owner stands behind each news source. Each article below names the company or body that owns its news source.",
  },
  lean: {
    label: "Left or right?", key: (a) => a.lean || "none", order: ["left", "centre-left", "centre", "centre-right", "right", "none"],
    names: { left: "Left", "centre-left": "Centre-left", centre: "Centre", "centre-right": "Centre-right", right: "Right", none: "No agreed label" },
    color: (k) => ({ left: "var(--l-left)", "centre-left": "var(--l-cl)", centre: "var(--l-centre)", "centre-right": "var(--l-cr)", right: "var(--l-right)", none: "var(--l-none)" } as Record<string, string>)[k] || "var(--l-none)",
    explain: () => "Set only where media-rating sites broadly agree. Most news sources outside the US and UK have no label.",
  },
  region: {
    label: "Where?", key: (a) => a.region, order: REGION_ORDER, names: {},
    color: (k) => regionColor(k), explain: () => "The part of the world each news source is based in.",
  },
};

export interface Group { k: string; n: number[]; name: string; short: string; color: string }
export function groupsFor(s: Story, L: Lens): Group[] {
  const g: Record<string, number[]> = {};
  s.articles.forEach((a, i) => { const k = L.key(a); (g[k] = g[k] || []).push(i + 1); });
  const keys = L.order.filter((k) => g[k]).concat(Object.keys(g).filter((k) => !L.order.includes(k)));
  return keys.map((k) => ({ k, n: g[k], name: L.names[k] || k, short: (L.short || {})[k] || L.names[k] || k, color: L.color(k) || "var(--l-none)" }));
}

/* Coverage counts ----------------------------------------------------------------------------- */

const WEST = new Set(["North America", "UK and Ireland", "Western Europe", "Oceania"]);  // Oceania: Australia and New Zealand
export const sideOf = (l: string) => (/left/.test(l || "") ? "left" : /right/.test(l || "") ? "right" : l === "centre" ? "centre" : "");

export function mix(arts: Article[]) {
  const m = { n: arts.length, own: {} as Record<string, number>, region: {} as Record<string, number>, side: { left: 0, centre: 0, right: 0 } as Record<string, number>, west: 0, rated: 0 };
  arts.forEach((a) => {
    m.own[a.owner] = (m.own[a.owner] || 0) + 1;
    m.region[a.region] = (m.region[a.region] || 0) + 1;
    const k = sideOf(a.lean);
    if (k) m.side[k] += 1;
    if (WEST.has(a.region)) m.west += 1;
  });
  m.rated = m.side.left + m.side.centre + m.side.right;
  return m;
}

export function blindspot(s: Story): string {
  const m = mix(s.articles);
  if (m.n < 6) return "";
  if (m.west / m.n < 0.2) return "Barely covered in the West";
  if (m.west / m.n > 0.8) return "Barely covered outside the West";
  if ((m.own.state || 0) / m.n > 0.55) return "Mostly state media";
  if (m.rated >= 8 && m.side.left / m.rated < 0.15) return "Left-leaning news sources barely covered it";
  if (m.rated >= 8 && m.side.right / m.rated < 0.15) return "Right-leaning news sources barely covered it";
  return "";
}

export function countries(s: Story): [string, number][] {
  const c: Record<string, number> = {};
  s.articles.forEach((a) => { c[a.country] = (c[a.country] || 0) + 1; });
  return Object.entries(c).sort((a, b) => b[1] - a[1]);
}

/** The comparison's first point about where coverage splits, for the front page. */
const LANG_FALLBACK: Record<string, string> = { es: "Spanish", fr: "French", pt: "Portuguese", hu: "Hungarian", zh: "Chinese",
  sr: "Serbian", ar: "Arabic", am: "Amharic", om: "Oromo", ko: "Korean", ku: "Kurdish", hi: "Hindi", fa: "Persian", ru: "Russian" };
/** "Spanish" for "es": the language a translated headline was written in (the pipeline's translate.py). */
export function langName(code?: string): string {
  const c = (code || "").toLowerCase();
  if (!c) return "another language";
  try {
    const n = new Intl.DisplayNames(["en"], { type: "language" }).of(c);
    if (n && n.toLowerCase() !== c) return n;
  } catch { /* an old browser or an unusual code */ }
  return LANG_FALLBACK[c] || "another language";
}

export function keyLine(s: Story): string {
  let sec = "", first = "";
  // a line citing an outlet run by a listed group stays on the story page only (never in share pictures or previews)
  const quiet = (l: string) => [...l.matchAll(/\[([\d,\s-]+)\]/g)].flatMap((m) => m[1].match(/\d+/g) || [])
    .some((n) => s.articles[Number(n) - 1]?.listed);
  for (const raw of (s.body || "").split("\n")) {
    const l = raw.trim();
    if (l.startsWith("## ")) { sec = l.slice(3).toLowerCase(); continue; }
    if (!l.startsWith("- ") || quiet(l)) continue;
    if (/disagree|differ|split|framing|words/.test(sec)) { first = l.slice(2); break; }
    if (!first && !/check/.test(sec)) first = l.slice(2);
  }
  const bold = first.match(/^\*\*(.+?)\*\*/);
  if (bold) return bold[1].replace(/[.:]$/, "") + ".";
  const one = first.split(/(?<=[.!?])\s+(?=[A-Z])/)[0] || "";
  return one.length > 170 ? one.slice(0, 160).replace(/\s+\S*$/, "") + "…" : one;
}

export function pic(s: Story): string[] {
  if (!s.pic) return [];
  try {
    const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return [...seg.segment(s.pic)].map((x) => x.segment).filter((x) => x.trim()).slice(0, 3);
  } catch {
    return [s.pic];
  }
}

export function when(iso?: string): string {
  const d = new Date(iso || "");
  if (isNaN(+d)) return "";
  return d.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export const dayLabel = (day: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) =>
  new Date(day + "T12:00:00").toLocaleDateString(undefined, opts);

/** Days between an edition and today, in the reader's own calendar. */
export function ageInDays(day: string): number {
  const today = new Date();
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = day.split("-").map(Number);
  return Math.round((t - Date.UTC(y, m - 1, d)) / 864e5);
}

/* The game -------------------------------------------------------------------------------------- */

export const BETS = [{ k: 1, name: "Hunch" }, { k: 2, name: "Sure" }, { k: 3, name: "Bet my byline" }];

export const worth = (g: GameState, i: number) => (g.hints[i] ? 50 : 100);
export const isRight = (g: GameState, rounds: Round[], i: number) => g.picks[i] !== null && g.picks[i] === rounds[i].answer;
export function pts(g: GameState, rounds: Round[], i: number): number {
  if (g.picks[i] === null || g.picks[i] === undefined) return 0;
  return isRight(g, rounds, i) ? worth(g, i) * g.bets[i] : -50 * (g.bets[i] - 1);
}
export const total = (g: GameState, rounds: Round[]) => Math.max(0, rounds.reduce((t, _r, i) => t + pts(g, rounds, i), 0));
export const score = (g: GameState, rounds: Round[]) => rounds.filter((_r, i) => isRight(g, rounds, i)).length;
export const isDone = (g: GameState, rounds: Round[]) => rounds.length > 0 && g.picks.length >= rounds.length && g.picks.slice(0, rounds.length).every((p) => p !== null);

export function emptyGame(n: number): GameState {
  return { picks: Array(n).fill(null), bets: Array(n).fill(1), hints: Array(n).fill(false) };
}
export function fixGame(g: Partial<GameState> | undefined, n: number): GameState {
  const out = emptyGame(n);
  if (!g) return out;
  for (let i = 0; i < n; i++) {
    if (g.picks && g.picks[i] !== undefined) out.picks[i] = g.picks[i] ?? null;
    if (g.bets && g.bets[i]) out.bets[i] = g.bets[i];
    if (g.hints && g.hints[i]) out.hints[i] = !!g.hints[i];
  }
  return out;
}

export function squares(g: GameState, rounds: Round[]): string {
  return rounds.map((_r, i) => (g.picks[i] === null ? "⬜" : (isRight(g, rounds, i) ? "🟩" : "🟥") + (g.bets[i] === 3 ? "🔥" : ""))).join("");
}

export function shareText(e: Edition, g: GameState, verdictTitle: string, url: string): string {
  const day = dayLabel(e.run.slice(0, 10), { day: "numeric", month: "short" });
  return [`Spin the Globe on News Lens · ${day}`, `${squares(g, e.rounds)} ${total(g, e.rounds)} pts`,
    `Ed the night editor calls me "${verdictTitle}".`,
    "Same news, different countries. Can you tell who wrote what? Then see how the whole world told it.", url].join("\n");
}

export function briefText(e: Edition, url: string): string {
  const day = dayLabel(e.run.slice(0, 10), { day: "numeric", month: "short" });
  const top = e.stories.slice(0, 5).map((s) => {
    const k = keyLine(s).replace(/\*\*/g, "");
    return `• ${s.title}${k ? ` (where they split: ${k.replace(/\.$/, "")})` : ""}`;
  });
  return [`News Lens · ${day}: how the world told today's news`, ...top,
    e.rounds.length ? "Plus today's game: guess which country wrote the headline." : "", url].filter(Boolean).join("\n");
}

/* Places a reader can follow: the countries and regions that appear in the edition ---------------- */

export function followables(e: Edition): { countries: [string, number][]; regions: string[] } {
  const c: Record<string, number> = {};
  e.stories.forEach((s) => s.involved.forEach((k) => { c[canon(k)] = (c[canon(k)] || 0) + 3; }));
  e.stories.forEach((s) => s.articles.forEach((a) => { c[a.country] = (c[a.country] || 0) + 1; }));
  const regions = REGION_ORDER.filter((r) => e.stories.some((s) => s.regions.includes(r)));
  return { countries: Object.entries(c).sort((a, b) => b[1] - a[1]), regions };
}

/* Topics: the pipeline gives every story in the two-hourly updates one of these --------------------------- */

export const TOPICS = ["Conflict", "Politics", "Business", "Tech", "Science", "Health", "Climate", "Disasters", "Crime & justice", "Sport", "Culture"];
/** Each topic's colour (white text on it stays readable: contrast 4.5:1 or more). */
export const TOPIC_COLORS: Record<string, string> = {
  Conflict: "#c92a2a", Politics: "#364fc7", Business: "#087f5b", Tech: "#6741d9", Science: "#1864ab", Health: "#c2410c",
  Climate: "#237032", Disasters: "#a61e4d", "Crime & justice": "#343a40", Sport: "#9c4f00", Culture: "#862e9c",
};
export const topicColor = (t?: string) => (t && TOPIC_COLORS[t]) || "#4a4370";
const TOPIC_SLUG: Record<string, string> = {
  Conflict: "conflict", Politics: "politics", Business: "business", Tech: "tech", Science: "science", Health: "health",
  Climate: "climate", Disasters: "disasters", "Crime & justice": "crime", Sport: "sport", Culture: "culture",
};
/** A topic's colour in the app: a CSS variable, so the dark theme can brighten it (styles.css, --t-*). */
export const topicVar = (t?: string) => (t && TOPIC_SLUG[t] ? `var(--t-${TOPIC_SLUG[t]}, ${TOPIC_COLORS[t]})` : "var(--t-none, #4a4370)");
/** How many stories the front page shows (the rest of the update is kept for alerts and links). */
export const NEWS_LIMIT = 10;
/** The country a story is most about: the first party involved, or else the country that covered it most. */
export function mainCountry(s: Story): string | null {
  if (s.involved && s.involved.length) return s.involved[0];
  const c = countries(s);
  return c.length ? c[0][0] : null;
}
export const topicFollow = (t: string) => "topic:" + t;
export const isTopicFollow = (f: string) => f.startsWith("topic:");
/** How a follow reads: "Iran", "Middle East", or the topic's name. */
export const followLabel = (f: string) => (isTopicFollow(f) ? f.slice(6) : cname(f));

/** Does a story concern something followed? Countries match the parties involved; regions match a big share of
 *  coverage; topics match the story's topic. */
export function storyMatches(s: Story, follows: string[]): string | null {
  for (const f of follows) {
    if (isTopicFollow(f)) { if (s.topic && s.topic === f.slice(6)) return s.topic; continue; }
    if (s.involved.some((k) => canon(k) === canon(f))) return cname(f);
    if (REGION_ORDER.includes(f) && pct(mix(s.articles).region[f] || 0, s.articles.length) >= 25) return f;
    if (new RegExp(`\\b${cname(f).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(s.title)) return cname(f);
  }
  return null;
}

/* Freshness: what's new, what grew, what changed since the reader last looked ------------------------------- */

/** "12 min ago", "3 hours ago", "yesterday". */
export function ago(iso?: string, now = Date.now()): string {
  const t = Date.parse(iso || "");
  if (isNaN(t)) return "";
  const min = Math.max(0, Math.round((now - t) / 6e4));
  if (min < 2) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  return h < 48 ? "yesterday" : `${Math.round(h / 24)} days ago`;
}
const hoursSince = (iso?: string, now = Date.now()) => (now - Date.parse(iso || "")) / 36e5;
/** First seen in the last 6 hours. */
export const isNew = (s: Story, now = Date.now()) => hoursSince(s.first_seen, now) <= 6;
/** New articles joined in the last 3 hours. */
export const isUpdated = (s: Story, now = Date.now()) => hoursSince(s.updated_at, now) <= 3;

export interface Change { more: number; moreOut: number; newCs: string[]; rewritten: boolean; at: string; key: string }
/** What changed in a story since the reader last opened it; null when nothing worth saying did. */
export function whatChanged(s: Story, rec?: ReadRec): Change | null {
  if (!rec || rec.n === undefined || !rec.at) return null;
  const outs = new Set(s.articles.map((a) => a.outlet)).size;
  const cs = [...new Set(s.articles.map((a) => a.country))];
  const newCs = rec.cs ? cs.filter((c) => !rec.cs!.includes(c)) : [];
  const more = s.articles.length - rec.n;
  const rewritten = !!(s.written_at && rec.w && Date.parse(s.written_at) > Date.parse(rec.w));
  if (more < 2 && !rewritten) return null;
  return { more: Math.max(0, more), moreOut: Math.max(0, outs - (rec.outs ?? outs)), newCs, rewritten, at: rec.at, key: rec.key || "" };
}
/** One line for a story card: "12 more articles from 5 more outlets · India and Brazil joined". */
export function changeLine(c: Change): string {
  const parts: string[] = [];
  if (c.more) parts.push(`${c.more} more article${c.more === 1 ? "" : "s"}` + (c.moreOut ? ` from ${c.moreOut} more news source${c.moreOut === 1 ? "" : "s"}` : ""));
  if (c.newCs.length) {
    const names = c.newCs.slice(0, 3).map(cname).concat(c.newCs.length > 3 ? [`${c.newCs.length - 3} more`] : []);
    parts.push(`${names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0]} joined`);
  }
  if (c.rewritten) parts.push("comparison rewritten");
  return parts.join(" · ");
}

/* "For you": the same stories, in an order that fits the reader --------------------------------------------- */

export interface Pick { s: Story; why: string | null; score: number; change: Change | null }
/** Sorts stories for one reader: what they follow first, then topics and places they keep opening, new and changed
 *  stories up, stories already read (and unchanged since) down. Nothing is hidden; only the order changes. */
export function forYou(stories: Story[], follows: string[], read: Record<string, ReadRec>, now = Date.now()): Pick[] {
  const topicW: Record<string, number> = {}, placeW: Record<string, number> = {};
  Object.values(read || {}).forEach((r) => {
    const age = (now - Date.parse(r.at || r.day + "T12:00:00")) / 864e5;
    if (!(age >= 0 && age <= 14)) return;
    const w = 1 - age / 15;
    if (r.topic) topicW[r.topic] = (topicW[r.topic] || 0) + w;
    (r.involved || []).forEach((c) => { placeW[canon(c)] = (placeW[canon(c)] || 0) + w; });
  });
  const n = stories.length || 1;
  return stories.map((s, i) => {
    const m = storyMatches(s, follows);
    const tw = s.topic ? Math.min(2, topicW[s.topic] || 0) : 0;
    const pw = Math.min(2, Math.max(0, ...s.involved.map((c) => placeW[canon(c)] || 0)));
    const rec = read ? read[s.sid] : undefined;
    const change = whatChanged(s, rec);
    const score = 1 - i / n + (m ? 2 : 0) + 0.45 * tw + 0.35 * pw + (isNew(s, now) && !rec ? 0.6 : 0)
      + (change ? 0.5 : 0) - (rec && !change ? 1.2 : 0);
    const why = m || (tw >= 0.8 || pw >= 0.8 ? "Like what you read" : null);
    return { s, why, score, change };
  }).sort((a, b) => b.score - a.score);
}
