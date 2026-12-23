import { createClient, type Session } from "@supabase/supabase-js";
import { useEffect, useSyncExternalStore } from "react";
import { APP_URL, SUPABASE_KEY, SUPABASE_URL, VAPID_PUBLIC_KEY } from "./config";
import type { Edition, GameState, ReadRec } from "./types";
import { score, total } from "./lib";
import { getApp, getPlay, markSynced, readingForAlerts } from "./store";

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "newslens-auth" },
});

/* Account state, shared by every screen ---------------------------------------------------------- */

export interface Profile { user_id: string; display_name: string; invite_code: string; follows: string[]; prefs: Record<string, unknown> }
export interface Stats {
  games: number; right: number; rounds: number; points: number; streak: number; best: number;
  member: boolean; freezes_left: number; week: string[]; last_day: string | null;
}
interface AccountState { ready: boolean; session: Session | null; profile: Profile | null; stats: Stats | null }

let state: AccountState = { ready: false, session: null, profile: null, stats: null };
let v = 0;
const subs = new Set<() => void>();
const set = (p: Partial<AccountState>) => { state = { ...state, ...p }; v++; subs.forEach((s) => s()); };
export function useAccount() {
  useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => v);
  return state;
}
export const account = () => state;

let loadedFor = "";
function onSession(session: Session | null) {
  set({ session, ready: true });
  if (session && session.user.id !== loadedFor) {
    loadedFor = session.user.id;
    // Leave the auth callback first, then load the account (calling Supabase inside the callback can deadlock).
    setTimeout(() => { void loadAccount(); }, 0);
  }
  if (!session) { loadedFor = ""; set({ profile: null, stats: null }); }
}
sb.auth.onAuthStateChange((_event, session) => onSession(session));
void sb.auth.getSession().then(({ data }) => onSession(data.session));

export async function loadAccount() {
  const uid = state.session?.user.id;
  if (!uid) return;
  let { data: profile } = await sb.from("lens_profiles").select("user_id, display_name, invite_code, follows, prefs").eq("user_id", uid).maybeSingle();
  if (!profile) {
    const app = getApp();
    const guess = (state.session?.user.email || "").split("@")[0].replace(/[._-]+/g, " ").replace(/\d+/g, "").trim();
    const name = guess ? guess.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 40) : "";
    await sb.from("lens_profiles").insert({ user_id: uid, display_name: name, follows: app.follows, prefs: { alerts: app.alerts } });
    ({ data: profile } = await sb.from("lens_profiles").select("user_id, display_name, invite_code, follows, prefs").eq("user_id", uid).maybeSingle());
  }
  set({ profile: (profile as Profile) || null });
  await syncPlays();
  await syncReads();
  await refreshStats();
}

export async function refreshStats() {
  if (!state.session) return;
  const { data } = await sb.rpc("lens_my_stats");
  set({ stats: (data as Stats) || null });
}

export async function saveName(name: string) {
  if (!state.profile) return;
  const display_name = name.trim().slice(0, 40);
  const { error } = await sb.from("lens_profiles").update({ display_name }).eq("user_id", state.profile.user_id);
  if (error) throw error;
  set({ profile: { ...state.profile, display_name } });
}

export async function saveFollows(follows: string[], alerts: unknown) {
  if (!state.profile) return;
  await sb.from("lens_profiles").update({ follows, prefs: { ...state.profile.prefs, alerts } }).eq("user_id", state.profile.user_id);
}

/* Signing in ---------------------------------------------------------------------------------------- */

export async function sendLink(email: string) {
  const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: APP_URL, shouldCreateUser: true } });
  if (error) throw error;
}
export async function verifyCode(email: string, token: string) {
  const { error } = await sb.auth.verifyOtp({ email: email.trim(), token: token.trim(), type: "email" });
  if (error) throw error;
}
/** The email's link carries a one-time token (#/verify/<hash>). Checking it needs nothing stored in this browser,
 *  so it works whichever app or browser opened the email. Done on a button press, so email scanners that
 *  open links can't use the token up. */
export async function verifyLink(tokenHash: string) {
  const { error } = await sb.auth.verifyOtp({ token_hash: tokenHash.trim(), type: "email" });
  if (error) throw error;
}
export async function signInWith(provider: "google" | "apple") {
  const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: APP_URL } });
  if (error) throw error;
}
export async function signOut() { await sb.auth.signOut(); }

/* Games ------------------------------------------------------------------------------------------------ */

export async function recordPlay(e: Edition, g: GameState): Promise<string | null> {
  if (!state.session) return null;
  const n = e.rounds.length;
  const { error } = await sb.rpc("lens_record_play", {
    p_run: e.run, p_picks: g.picks.slice(0, n), p_bets: g.bets.slice(0, n), p_hints: g.hints.slice(0, n),
    p_right: score(g, e.rounds), p_points: total(g, e.rounds),
  });
  if (error) return error.message;
  markSynced(e.run);
  await refreshStats();
  return null;
}

/** Sends finished games that were played before signing in (only recent editions are accepted). */
async function syncPlays() {
  const { games } = getPlay();
  const { synced } = getApp();
  for (const [run, g] of Object.entries(games)) {
    if (synced[run] || !g || !g.picks || g.picks.some((p) => p === null || p === undefined)) continue;
    const n = g.picks.length;
    const { error } = await sb.rpc("lens_record_play", {
      p_run: run, p_picks: g.picks, p_bets: (g.bets || []).slice(0, n), p_hints: (g.hints || []).slice(0, n), p_right: 0, p_points: 0,
    });
    if (!error) markSynced(run);
  }
}

/* Reading history ------------------------------------------------------------------------------------- */

export async function saveRead(run: string, sid: string, rec: ReadRec) {
  if (!state.session) return;
  await sb.from("lens_reads").upsert({ user_id: state.session.user.id, run, sid, title: rec.title, own: rec.own, region: rec.region, side: rec.side, read_at: new Date().toISOString() });
}
async function syncReads() {
  if (!state.session) return;
  const reads = Object.entries(getPlay().read || {}).slice(-80);
  if (!reads.length) return;
  await sb.from("lens_reads").upsert(reads.map(([sid, r]) => ({
    user_id: state.session!.user.id, run: `${r.day}_0000`, sid, title: r.title, own: r.own, region: r.region, side: r.side,
  })), { ignoreDuplicates: true });
}
export interface RemoteRead { sid: string; run: string; title: string; own: Record<string, number>; region: Record<string, number>; side: Record<string, number>; read_at: string }
export async function myReads(days = 60): Promise<RemoteRead[]> {
  if (!state.session) return [];
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const { data } = await sb.from("lens_reads").select("sid, run, title, own, region, side, read_at").gte("read_at", since).order("read_at", { ascending: false }).limit(500);
  return (data as RemoteRead[]) || [];
}
export async function forgetRemoteReads() {
  if (!state.session) return;
  await sb.from("lens_reads").delete().eq("user_id", state.session.user.id);
}

/* Friends ------------------------------------------------------------------------------------------------ */

export interface Board { user_id: string; display_name: string; is_me: boolean; week_points: number; week_games: number; streak: number }
export async function leaderboard(): Promise<Board[]> {
  const { data, error } = await sb.rpc("lens_leaderboard");
  if (error) throw error;
  return (data as Board[]) || [];
}
export async function addFriend(code: string): Promise<string> {
  const { data, error } = await sb.rpc("lens_add_friend", { p_code: code });
  if (error) throw error;
  return data as string;
}
export async function removeFriend(id: string) {
  const { error } = await sb.rpc("lens_remove_friend", { p_friend: id });
  if (error) throw error;
}
export const inviteLink = (code: string) => `${APP_URL}#/join/${encodeURIComponent(code)}`;

/* Members ------------------------------------------------------------------------------------------------- */

export async function spendFreeze(day: string) {
  const { data, error } = await sb.rpc("lens_use_freeze", { p_day: day });
  if (error) throw error;
  set({ stats: data as Stats });
}
export interface ArchiveRow { run: string; day: string; stories: number; rounds: number }
export async function archiveList(): Promise<ArchiveRow[]> {
  const { data, error } = await sb.from("lens_editions").select("run, day, stories, rounds").order("run", { ascending: false }).limit(120);
  if (error) throw error;
  return (data as ArchiveRow[]) || [];
}
export async function archiveEdition(run: string): Promise<Edition | null> {
  const { data, error } = await sb.from("lens_editions").select("data").eq("run", run).maybeSingle();
  if (error) throw error;
  return data ? (data.data as Edition) : null;
}
export async function joinWaitlist(email: string) {
  const { error } = await sb.rpc("lens_waitlist_join", { p_email: email });
  if (error) throw new Error(error.message.includes("check") ? "That email address doesn't look right." : error.message);
}

/* The email brief ------------------------------------------------------------------------------------------- */

export async function joinBrief(email: string, freq: "daily" | "weekly") {
  const { error } = await sb.rpc("lens_brief_join", { p_email: email, p_freq: freq });
  if (error) throw new Error(error.message.includes("check") ? "That email address doesn't look right." : error.message);
}

/* Push alerts ------------------------------------------------------------------------------------------------- */

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
export const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function keyBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export async function enablePush(): Promise<void> {
  if (!pushSupported()) throw new Error(isIOS() && !isStandalone()
    ? "On iPhone, alerts work once News Lens is on your Home Screen: tap Share, then Add to Home Screen."
    : "This browser can't show alerts.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Alerts are blocked. You can allow them in your phone's settings for this site.");
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ||
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
  await savePush(sub);
}

export async function savePush(sub?: PushSubscription | null) {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.ready;
  sub = sub || (await reg.pushManager.getSubscription());
  if (!sub) return;
  const j = sub.toJSON();
  const app = getApp();
  const { error } = await sb.rpc("lens_push_save", {
    p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth,
    // The reading streak rides along with the alert switches, so the morning alert can mention it.
    p_prefs: { ...app.alerts, read: readingForAlerts() }, p_follows: app.follows, p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  if (error) throw error;
}

export async function disablePush() {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    await sb.rpc("lens_push_drop", { p_endpoint: sub.endpoint });
    await sub.unsubscribe();
  }
}

/** Re-sends alert settings when follows or switches change (debounced by the caller). */
export function useSyncPrefs(dep: unknown) {
  useEffect(() => {
    const t = setTimeout(() => {
      const app = getApp();
      if (app.pushOn) void savePush().catch(() => undefined);
      if (state.profile) void saveFollows(app.follows, app.alerts);
    }, 700);
    return () => clearTimeout(t);
  }, [dep]);
}
