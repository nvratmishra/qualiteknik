import type { Edition, Live, More } from "./types";

const CACHE_KEY = "newslens-app-edition";
const LIVE_KEY = "newslens-app-live";

/** Today's edition: /news/edition.json if the pipeline wrote one, else the data inside the published game page.
 *  The last good copy is kept on the phone, so the app opens offline. */
export async function loadEdition(): Promise<{ edition: Edition; offline: boolean }> {
  try {
    const edition = await fetchEdition();
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(edition)); } catch { /* storage full: carry on */ }
    return { edition, offline: false };
  } catch (err) {
    const kept = cachedEdition();
    if (kept) return { edition: kept, offline: true };
    throw err;
  }
}

export function cachedEdition(): Edition | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? check(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

async function fetchEdition(): Promise<Edition> {
  try {
    const r = await fetch("/news/edition.json", { cache: "no-cache" });
    if (r.ok && (r.headers.get("content-type") || "").includes("json")) return check(await r.json());
  } catch { /* fall through to the page */ }
  const r = await fetch("/news/index.html", { cache: "no-cache" });
  if (!r.ok) throw new Error(`The edition did not load (${r.status}).`);
  return check(extractData(await r.text()));
}

/** Pulls `const DATA = {...}` out of the game page without running any of its code. */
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
    else if (c === "}") {
      depth--;
      if (depth === 0) return JSON.parse(html.slice(start, i + 1));
    }
  }
  throw new Error("The edition in the page is cut short.");
}

function check(x: unknown): Edition {
  const e = x as Edition;
  if (!e || typeof e.run !== "string" || !Array.isArray(e.stories)) throw new Error("That edition is not readable.");
  e.rounds = Array.isArray(e.rounds) ? e.rounds : [];
  e.flags = e.flags || {};
  e.places = e.places || {};
  return e;
}

export const editionDay = (e: Edition) => e.run.slice(0, 10);

/* The two-hourly update of the news (/news/live.json) ------------------------------------------------ */

/** The latest update, or null before the first one exists. The last good copy is kept on the phone. */
export async function loadLive(): Promise<Live | null> {
  try {
    const r = await fetch("/news/live.json", { cache: "no-cache" });
    if (r.status === 404) return cachedLive();
    if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) throw new Error(`The update did not load (${r.status}).`);
    const live = checkLive(await r.json());
    try { localStorage.setItem(LIVE_KEY, JSON.stringify(live)); } catch { /* storage full: carry on */ }
    return live;
  } catch {
    return cachedLive();
  }
}

export function cachedLive(): Live | null {
  try {
    const raw = localStorage.getItem(LIVE_KEY);
    return raw ? checkLive(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function checkLive(x: unknown): Live {
  const l = x as Live;
  if (!l || typeof l.update !== "string" || !Array.isArray(l.stories)) throw new Error("That update is not readable.");
  l.flags = l.flags || {};
  l.places = l.places || {};
  return l;
}

/** The stories ranked after the top ones (more.json), fetched only when the reader scrolls that far. */
export async function loadMore(): Promise<More | null> {
  try {
    const r = await fetch("/news/more.json", { cache: "no-cache" });
    if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) return null;
    const m = (await r.json()) as More;
    if (!m || typeof m.update !== "string" || !Array.isArray(m.stories)) return null;
    m.flags = m.flags || {};
    return m;
  } catch {
    return null;
  }
}

/** What the news screens show: the morning edition with its stories swapped for the latest update's (the front page
 *  shows the top NEWS_LIMIT of them; the rest stay reachable from links and alerts).
 *  The game (rounds, its stories) always stays the morning edition's. If the updates have stopped and the
 *  morning edition is newer, the edition's own stories are shown. */
export function newsView(e: Edition, live: Live | null, more?: More | null): Edition {
  if (!live || live.stories.length === 0 || e.run > live.update) return e;
  return {
    ...e, stories: live.stories, flags: { ...e.flags, ...live.flags, ...(more ? more.flags : {}) }, places: { ...e.places, ...live.places },
    followed: live.followed || e.followed, live: { update: live.update, updated: live.updated },
  };
}
