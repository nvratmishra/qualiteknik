import { useSyncExternalStore } from "react";
import type { Edition, GameState, ReadRec, Story } from "./types";
import { fixGame, isDone, keyLine, mix } from "./lib";

/* What the app keeps on the phone.
   "newslens-play" is shared with the web edition at /news (same site), so a game started there carries on here.
   "newslens-app" holds the app's own settings. */

const PLAY_KEY = "newslens-play";
const APP_KEY = "newslens-app";

export type Motion = "auto" | "ios" | "material";
export interface AlertPrefs { split: boolean; reminder: boolean; breaking: boolean }

interface PlayData {
  games: Record<string, Partial<GameState>>;
  streak: { last: string; n: number };
  read: Record<string, ReadRec>;
  [k: string]: unknown;               // other fields the web edition keeps (feedback answers and so on)
}
interface AppData {
  motion: Motion;
  follows: string[];
  alerts: AlertPrefs;
  pushOn: boolean;
  brief: { email: string; freq: "daily" | "weekly" } | null;
  waitlisted: string;
  synced: Record<string, boolean>;     // runs already sent to the account
  finished: Record<string, string>;    // run -> the day (on this phone) the game was finished
  seenWelcome: boolean;
  order: "foryou" | "top";             // how the front page sorts the stories
  alertsV: number;                     // 2: "Big updates" alerts exist (they were "coming soon" before)
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? Object.assign({}, fallback, JSON.parse(raw)) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

let play: PlayData = readJSON<PlayData>(PLAY_KEY, { games: {}, streak: { last: "", n: 0 }, read: {} });
let app: AppData = readJSON<AppData>(APP_KEY, {
  motion: "auto", follows: [], alerts: { split: true, reminder: true, breaking: true }, pushOn: false,
  brief: null, waitlisted: "", synced: {}, finished: {}, seenWelcome: false, order: "foryou", alertsV: 2,
});
// "Big breaking stories" used to say "coming soon", so nobody really chose to leave it off: it is now the alert for
// big updates on what you follow, and starts switched on. The app sends the new setting to the server once (App.tsx).
export let alertsMigrated = false;
if (app.alertsV !== 2) {
  app.alerts = { ...app.alerts, breaking: true };
  app.alertsV = 2;
  alertsMigrated = true;
  try { localStorage.setItem(APP_KEY, JSON.stringify(app)); } catch { /* storage blocked */ }
}
play.games = play.games || {};
play.read = play.read || {};
play.streak = play.streak || { last: "", n: 0 };

let version = 0;
const listeners = new Set<() => void>();
function emit() { version++; listeners.forEach((l) => l()); }
export function subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l); }
export function useLocal() { useSyncExternalStore(subscribe, () => version); return { play, app }; }

// Another tab (the web edition, say) changed the shared game: pick it up.
addEventListener("storage", (e) => {
  if (e.key === PLAY_KEY) { play = readJSON<PlayData>(PLAY_KEY, play); emit(); }
});

function savePlay() {
  // Merge into what is stored now, so fields only the web edition writes are kept.
  const now = readJSON<PlayData>(PLAY_KEY, play);
  play = { ...now, games: { ...now.games, ...play.games }, streak: play.streak, read: { ...now.read, ...play.read } };
  writeJSON(PLAY_KEY, play);
  emit();
}
function saveApp() { writeJSON(APP_KEY, app); emit(); }

/* Games ------------------------------------------------------------------------------------- */

export function gameFor(e: Edition): GameState {
  return fixGame(play.games[e.run], e.rounds.length);
}

export function setGame(e: Edition, g: GameState) {
  const wasDone = isDone(gameFor(e), e.rounds);
  play.games[e.run] = g;
  const day = e.run.slice(0, 10);
  if (!wasDone && isDone(g, e.rounds)) {
    const t = new Date();
    app.finished = { ...(app.finished || {}), [e.run]: `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}` };
    saveApp();
  }
  if (!wasDone && isDone(g, e.rounds) && play.streak.last !== day) {
    const before = new Date(day + "T12:00:00");
    before.setDate(before.getDate() - 1);
    const yesterday = before.toISOString().slice(0, 10);
    play.streak = { last: day, n: play.streak.last === yesterday ? play.streak.n + 1 : 1 };
  }
  savePlay();
}

export function resetGame(e: Edition) {
  const now = readJSON<PlayData>(PLAY_KEY, play);
  const games = { ...now.games, ...play.games };
  delete games[e.run];
  play = { ...now, games, streak: play.streak, read: { ...now.read, ...play.read } };
  writeJSON(PLAY_KEY, play);
  emit();
}

export function localStreak(todayRun?: string): number {
  if (!play.streak.last) return 0;
  // A streak still counts if the last game was today's edition or the one before.
  if (!todayRun) return play.streak.n;
  const day = todayRun.slice(0, 10);
  const d = new Date(day + "T12:00:00");
  d.setDate(d.getDate() - 1);
  return play.streak.last === day || play.streak.last === d.toISOString().slice(0, 10) ? play.streak.n : 0;
}

/* Reading history (kept on this phone; also sent to the account when signed in) ------------------ */

/** Notes a story as read, with what it looked like then, so next time the app can say what changed. */
export function rememberRead(e: Edition, s: Story): ReadRec {
  const m = mix(s.articles);
  const rec: ReadRec = {
    title: s.title, day: e.run.slice(0, 10), own: m.own, region: m.region, side: m.side,
    at: new Date().toISOString(), n: s.articles.length, outs: new Set(s.articles.map((a) => a.outlet)).size,
    cs: [...new Set(s.articles.map((a) => a.country))], key: keyLine(s), w: s.written_at, topic: s.topic, involved: s.involved,
  };
  play.read[s.sid] = rec;
  savePlay();
  return rec;
}
export function forgetReads() { play.read = {}; writeJSON(PLAY_KEY, { ...readJSON<PlayData>(PLAY_KEY, play), read: {} }); emit(); }

/* App settings ----------------------------------------------------------------------------------- */

export function setMotion(m: Motion) { app.motion = m; saveApp(); }
export function setFollows(f: string[]) { app.follows = f; saveApp(); }
export function toggleFollow(place: string) {
  app.follows = app.follows.includes(place) ? app.follows.filter((x) => x !== place) : [...app.follows, place];
  saveApp();
}
export function setAlerts(a: Partial<AlertPrefs>) { app.alerts = { ...app.alerts, ...a }; saveApp(); }
export function setPushOn(on: boolean) { app.pushOn = on; saveApp(); }
export function setBrief(b: AppData["brief"]) { app.brief = b; saveApp(); }
export function setWaitlisted(email: string) { app.waitlisted = email; saveApp(); }
export function markSynced(run: string) { app.synced = { ...app.synced, [run]: true }; saveApp(); }
export function setSeenWelcome() { app.seenWelcome = true; saveApp(); }
export function setOrder(o: AppData["order"]) { app.order = o; saveApp(); }
export const getApp = () => app;
export const getPlay = () => play;
