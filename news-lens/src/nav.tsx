import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Motion } from "./store";

/* The app's navigator: one stack of screens per tab, moved with the platform's own kind of motion.
   iOS style: screens push in from the right (the one behind slides a third of the way and dims), sheets rise
   from the bottom, and an edge swipe takes you back. Material (Android): a short slide with a fade (shared axis),
   and tabs fade through. "Reduce motion" on the phone switches every move to an instant change. */

export type Route =
  | { name: "today" } | { name: "hub" } | { name: "following" } | { name: "me" }
  | { name: "story"; sid: string; run?: string }
  | { name: "round"; run?: string; at?: number }
  | { name: "result"; run?: string }
  | { name: "signin"; why?: string }
  | { name: "verify"; token: string }
  | { name: "leaderboard" } | { name: "brief" } | { name: "paywall" } | { name: "member" }
  | { name: "mix" } | { name: "archive" } | { name: "join"; code: string } | { name: "settings" } | { name: "intro" };

export type Tab = "today" | "play" | "following" | "me";
export const TABS: Tab[] = ["today", "play", "following", "me"];
const ROOT: Record<Tab, Route> = { today: { name: "today" }, play: { name: "hub" }, following: { name: "following" }, me: { name: "me" } };
const MODAL = new Set<Route["name"]>(["round", "result", "signin", "verify", "paywall", "join", "intro"]);

export interface Entry { key: string; route: Route; modal: boolean; tab: Tab }
type Kind = "push" | "pop" | "up" | "down" | "fade";
interface Anim { kind: Kind; from: string; to: string; phase: "pre" | "run"; drop?: string[] }
interface State { tab: Tab; stacks: Record<Tab, Entry[]>; anim: Anim | null }

let seq = 0;
const entry = (route: Route, tab: Tab): Entry => ({ key: `${route.name}-${++seq}`, route, modal: MODAL.has(route.name), tab });

/* Poses ------------------------------------------------------------------------------------------- */

interface Pose { tf: string; op: number; flt: string }
interface Side { a: Pose; b: Pose; tr: string; sh?: string }
interface Move { dur: number; fromTop: boolean; to: Side; from: Side }
const P0: Pose = { tf: "translate3d(0,0,0) scale(1)", op: 1, flt: "brightness(1)" };
const pz = (o: Partial<Pose>): Pose => ({ ...P0, ...o });
const IE = "cubic-bezier(.32,.72,0,1)", ME = "cubic-bezier(.2,0,0,1)";
const SH_X = "-12px 0 32px rgba(28,18,89,.22)", SH_Y = "0 -12px 32px rgba(28,18,89,.22)";

const MOVES: Record<"ios" | "material", Record<Kind, Move>> = {
  ios: {
    push: { dur: 500, fromTop: false,
      to: { a: pz({ tf: "translate3d(100%,0,0) scale(1)" }), b: P0, tr: `transform 500ms ${IE}`, sh: SH_X },
      from: { a: P0, b: pz({ tf: "translate3d(-30%,0,0) scale(1)", flt: "brightness(.82)" }), tr: `transform 500ms ${IE}, filter 500ms ${IE}` } },
    pop: { dur: 450, fromTop: true,
      from: { a: P0, b: pz({ tf: "translate3d(100%,0,0) scale(1)" }), tr: `transform 450ms ${IE}`, sh: SH_X },
      to: { a: pz({ tf: "translate3d(-30%,0,0) scale(1)", flt: "brightness(.82)" }), b: P0, tr: `transform 450ms ${IE}, filter 450ms ${IE}` } },
    up: { dur: 520, fromTop: false,
      to: { a: pz({ tf: "translate3d(0,100%,0) scale(1)" }), b: P0, tr: `transform 520ms ${IE}`, sh: SH_Y },
      from: { a: P0, b: pz({ tf: "translate3d(0,0,0) scale(.94)", flt: "brightness(.75)" }), tr: `transform 520ms ${IE}, filter 520ms ${IE}` } },
    down: { dur: 460, fromTop: true,
      from: { a: P0, b: pz({ tf: "translate3d(0,100%,0) scale(1)" }), tr: `transform 460ms ${IE}`, sh: SH_Y },
      to: { a: pz({ tf: "translate3d(0,0,0) scale(.94)", flt: "brightness(.75)" }), b: P0, tr: `transform 460ms ${IE}, filter 460ms ${IE}` } },
    fade: { dur: 260, fromTop: false,
      to: { a: pz({ op: 0 }), b: P0, tr: "opacity 260ms ease" },
      from: { a: P0, b: P0, tr: "none" } },
  },
  material: {
    push: { dur: 300, fromTop: false,
      to: { a: pz({ tf: "translate3d(30px,0,0) scale(1)", op: 0 }), b: P0, tr: `transform 300ms ${ME}, opacity 210ms linear 90ms` },
      from: { a: P0, b: pz({ tf: "translate3d(-30px,0,0) scale(1)", op: 0 }), tr: `transform 300ms ${ME}, opacity 90ms linear` } },
    pop: { dur: 300, fromTop: false,
      to: { a: pz({ tf: "translate3d(-30px,0,0) scale(1)", op: 0 }), b: P0, tr: `transform 300ms ${ME}, opacity 210ms linear 90ms` },
      from: { a: P0, b: pz({ tf: "translate3d(30px,0,0) scale(1)", op: 0 }), tr: `transform 300ms ${ME}, opacity 90ms linear` } },
    up: { dur: 400, fromTop: false,
      to: { a: pz({ tf: "translate3d(0,100%,0) scale(1)" }), b: P0, tr: "transform 400ms cubic-bezier(.05,.7,.1,1)", sh: SH_Y },
      from: { a: P0, b: pz({ flt: "brightness(.85)" }), tr: `filter 400ms ${ME}` } },
    down: { dur: 240, fromTop: true,
      from: { a: P0, b: pz({ tf: "translate3d(0,100%,0) scale(1)" }), tr: "transform 240ms cubic-bezier(.3,0,.8,.15)", sh: SH_Y },
      to: { a: pz({ flt: "brightness(.85)" }), b: P0, tr: `filter 240ms ${ME}` } },
    fade: { dur: 300, fromTop: false,
      to: { a: pz({ tf: "translate3d(0,0,0) scale(.92)", op: 0 }), b: P0, tr: `opacity 210ms linear 90ms, transform 210ms ${ME} 90ms` },
      from: { a: P0, b: pz({ op: 0 }), tr: "opacity 90ms linear" } },
  },
};

export const isAndroid = () => /Android/i.test(navigator.userAgent);
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const styleFor = (m: Motion): "ios" | "material" => (m === "auto" ? (isAndroid() ? "material" : "ios") : m);

/* Deep links: #/story/s636, #/play, #/join/CODE ---------------------------------------------------- */

export function routeToHash(r: Route): string {
  switch (r.name) {
    case "story": return `#/story/${r.sid}${r.run ? "/" + r.run : ""}`;
    case "round": return "#/play";
    case "result": return "#/pass";
    case "join": return `#/join/${encodeURIComponent(r.code)}`;
    case "verify": return "#/me";             // the token is single-use: never keep it in the address bar
    case "signin": return "#/me";
    case "intro": return "#/";                // a reload after the introduction lands on the front page
    case "today": return "#/";
    case "hub": return "#/game";
    default: return `#/${r.name}`;
  }
}
function fromHash(hash: string): { tab: Tab; extra: Route[] } {
  const p = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const [a, b, c] = p;
  if (a === "story" && b) return { tab: "today", extra: [{ name: "story", sid: b, run: c }] };
  if (a === "play") return { tab: "play", extra: [{ name: "round" }] };
  if (a === "pass") return { tab: "play", extra: [{ name: "result" }] };
  if (a === "game") return { tab: "play", extra: [] };
  if (a === "join" && b) return { tab: "play", extra: [{ name: "join", code: decodeURIComponent(b) }] };
  if (a === "verify" && b) return { tab: "me", extra: [{ name: "verify", token: decodeURIComponent(b) }] };
  if (a === "signin") return { tab: "me", extra: [{ name: "signin", why: b }] };
  if (a === "intro") return { tab: "today", extra: [{ name: "intro" }] };
  if (a === "following") return { tab: "following", extra: [] };
  if (a === "brief") return { tab: "following", extra: [{ name: "brief" }] };
  if (a === "me") return { tab: "me", extra: [] };
  if (a === "leaderboard") return { tab: "play", extra: [{ name: "leaderboard" }] };
  if (a === "member" || a === "paywall" || a === "mix" || a === "archive" || a === "settings") return { tab: "me", extra: [{ name: a } as Route] };
  return { tab: "today", extra: [] };
}

/* The navigator ------------------------------------------------------------------------------------- */

interface Nav {
  tab: Tab;
  top: Entry;
  depth: number;
  push: (r: Route) => void;
  replace: (r: Route) => void;
  back: () => void;
  dismiss: () => void;
  switchTab: (t: Tab) => void;
}
const NavCtx = createContext<Nav | null>(null);
export const useNav = () => {
  const n = useContext(NavCtx);
  if (!n) throw new Error("useNav outside the navigator");
  return n;
};
const EntryCtx = createContext<Entry | null>(null);
export const useEntry = () => useContext(EntryCtx) as Entry;

export function Navigator({ motion, render, tabBar }: {
  motion: Motion;
  render: (e: Entry) => ReactNode;
  tabBar: (tab: Tab, visible: boolean, go: (t: Tab) => void) => ReactNode;
}) {
  const [st, setSt] = useState<State>(() => {
    const { tab, extra } = fromHash(location.hash);
    const stacks = Object.fromEntries(TABS.map((t) => [t, [entry(ROOT[t], t)]])) as Record<Tab, Entry[]>;
    extra.forEach((r) => stacks[tab].push(entry(r, tab)));
    return { tab, stacks, anim: null };
  });
  const stRef = useRef(st);
  stRef.current = st;
  const style = styleFor(motion);
  const styleRef = useRef(style);
  styleRef.current = style;
  const els = useRef(new Map<string, HTMLElement>());
  const timer = useRef<number>(0);

  const run = useCallback((next: State, commit: State) => {
    const anim = next.anim;
    if (!anim || reduced()) { setSt({ ...commit, anim: null }); return; }
    setSt(next);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      setSt((s) => (s.anim ? { ...s, anim: { ...s.anim, phase: "run" } } : s));
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setSt({ ...commit, anim: null }), MOVES[styleRef.current][anim.kind].dur + 40);
    }));
  }, []);

  const push = useCallback((r: Route) => {
    const s = stRef.current;
    if (s.anim) return;
    const stack = s.stacks[s.tab], top = stack[stack.length - 1];
    if (r.name === top.route.name && JSON.stringify(r) === JSON.stringify(top.route)) return;
    const e = entry(r, s.tab);
    const stacks = { ...s.stacks, [s.tab]: [...stack, e] };
    const kind: Kind = e.modal && !top.modal ? "up" : "push";
    run({ ...s, stacks, anim: { kind, from: top.key, to: e.key, phase: "pre" } }, { ...s, stacks });
  }, [run]);

  const replace = useCallback((r: Route) => {
    const s = stRef.current;
    if (s.anim) return;
    const stack = s.stacks[s.tab], top = stack[stack.length - 1];
    const e = entry(r, s.tab);
    const during = { ...s.stacks, [s.tab]: [...stack, e] };
    const after = { ...s.stacks, [s.tab]: [...stack.slice(0, -1), e] };
    run({ ...s, stacks: during, anim: { kind: "push", from: top.key, to: e.key, phase: "pre" } }, { ...s, stacks: after });
  }, [run]);

  const popTo = useCallback((index: number) => {
    const s = stRef.current;
    if (s.anim) return;
    const stack = s.stacks[s.tab];
    if (index < 0 || index >= stack.length - 1) return;
    const top = stack[stack.length - 1], to = stack[index];
    const firstGone = stack[index + 1];
    const kind: Kind = firstGone.modal && !to.modal ? "down" : "pop";
    const stacks = { ...s.stacks, [s.tab]: stack.slice(0, index + 1) };
    run({ ...s, anim: { kind, from: top.key, to: to.key, phase: "pre", drop: stack.slice(index + 1, -1).map((x) => x.key) } }, { ...s, stacks });
  }, [run]);

  const back = useCallback(() => {
    const s = stRef.current;
    popTo(s.stacks[s.tab].length - 2);
  }, [popTo]);

  const dismiss = useCallback(() => {
    // Close every sheet on top, back to the last screen that is not a sheet.
    const s = stRef.current, stack = s.stacks[s.tab];
    let i = stack.length - 1;
    while (i > 0 && stack[i].modal) i--;
    if (stack[i].modal) i = 0;
    popTo(i === stack.length - 1 ? stack.length - 2 : i);
  }, [popTo]);

  const switchTab = useCallback((t: Tab) => {
    const s = stRef.current;
    if (s.anim) return;
    if (t === s.tab) { popTo(0); return; }
    const from = s.stacks[s.tab][s.stacks[s.tab].length - 1], to = s.stacks[t][s.stacks[t].length - 1];
    run({ ...s, tab: t, anim: { kind: "fade", from: from.key, to: to.key, phase: "pre" } }, { ...s, tab: t });
  }, [run, popTo]);

  /* The phone's back button and back gesture (Android, and the browser's) ------------------------------
     The app keeps at most two history entries: a base entry, and a "guard" entry while a screen is pushed.
     Going back to the base pops one screen. A new #link opened while the app is running (a notification,
     an invite link) arrives as a fresh entry with no state, and opens its screen. */
  const guard = useRef(false), ignore = useRef(0);
  const stack = st.stacks[st.tab], top = stack[stack.length - 1], depth = stack.length - 1;
  // The base entry is the tab's first screen (so a one-time sign-in link never stays in the history).
  useEffect(() => {
    const first = stRef.current.stacks[stRef.current.tab][0];
    history.replaceState({ nlBase: 1 }, "", location.pathname + location.search + routeToHash(first.route));
  }, []);
  useEffect(() => {
    const hash = routeToHash(top.route);
    if (depth > 0 && !guard.current) { history.pushState({ nlGuard: 1 }, "", hash); guard.current = true; }
    else history.replaceState(history.state, "", hash);
    if (depth === 0 && guard.current && !st.anim) { guard.current = false; ignore.current++; history.back(); }
  }, [top.key, depth, st.anim]);
  useEffect(() => {
    const onPop = (ev: PopStateEvent) => {
      if (ignore.current > 0) { ignore.current--; return; }
      const state = ev.state as { nlBase?: number; nlGuard?: number } | null;
      const s = stRef.current;
      if (state && state.nlBase) {
        guard.current = false;
        if (s.stacks[s.tab].length > 1) back();
        return;
      }
      if (state && state.nlGuard) { guard.current = true; return; }
      // A link opened while the app was running.
      history.replaceState({ nlBase: 1 }, "", location.href);
      guard.current = false;
      const { tab, extra } = fromHash(location.hash);
      const root = s.stacks[tab][0];
      clearTimeout(timer.current);
      setSt({ tab, stacks: { ...s.stacks, [tab]: [root, ...extra.map((r) => entry(r, tab))] }, anim: null });
    };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, [back]);

  /* iOS edge swipe back (in the installed app, where Safari's own swipe isn't there) ------------------ */
  const swipe = useRef<{ x: number; t: number; dx: number; topEl: HTMLElement; belowEl: HTMLElement; w: number } | null>(null);
  const canSwipe = style === "ios" && depth > 0 && !top.modal && !st.anim &&
    (matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true || location.search.includes("swipe"));
  const onPointerDown = (ev: React.PointerEvent) => {
    if (!canSwipe || ev.clientX > 24 || ev.pointerType === "mouse") return;
    const topEl = els.current.get(top.key), belowEl = els.current.get(stack[stack.length - 2].key);
    if (!topEl || !belowEl) return;
    swipe.current = { x: ev.clientX, t: performance.now(), dx: 0, topEl, belowEl, w: topEl.clientWidth };
    belowEl.style.display = "block";
    belowEl.style.transition = topEl.style.transition = "none";
    topEl.style.boxShadow = SH_X;
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
  };
  const onPointerMove = (ev: React.PointerEvent) => {
    const g = swipe.current;
    if (!g) return;
    g.dx = Math.max(0, ev.clientX - g.x);
    const f = Math.min(1, g.dx / g.w);
    g.topEl.style.transform = `translate3d(${g.dx}px,0,0)`;
    g.belowEl.style.transform = `translate3d(${-30 + 30 * f}%,0,0)`;
    g.belowEl.style.filter = `brightness(${0.82 + 0.18 * f})`;
  };
  const onPointerUp = () => {
    const g = swipe.current;
    if (!g) return;
    swipe.current = null;
    const v = g.dx / Math.max(1, performance.now() - g.t);
    const done = g.dx > g.w * 0.35 || (v > 0.45 && g.dx > 30);
    const tr = `transform 320ms ${IE}, filter 320ms ${IE}`;
    g.topEl.style.transition = g.belowEl.style.transition = tr;
    g.topEl.style.transform = done ? "translate3d(100%,0,0)" : "translate3d(0,0,0)";
    g.belowEl.style.transform = done ? "translate3d(0,0,0)" : "translate3d(-30%,0,0)";
    g.belowEl.style.filter = done ? "brightness(1)" : "brightness(.82)";
    window.setTimeout(() => {
      for (const el of [g.topEl, g.belowEl]) { el.style.transition = ""; el.style.transform = ""; el.style.filter = ""; el.style.boxShadow = ""; }
      if (done) {
        const s = stRef.current;
        setSt({ ...s, stacks: { ...s.stacks, [s.tab]: s.stacks[s.tab].slice(0, -1) }, anim: null });
        if (guard.current) { guard.current = false; ignore.current++; history.back(); }
      } else g.belowEl.style.display = "";
    }, 330);
  };

  /* Layout -------------------------------------------------------------------------------------------- */
  const moves = MOVES[style];
  const all = TABS.flatMap((t) => st.stacks[t]);
  const anim = st.anim;
  const styleOf = (e: Entry): React.CSSProperties => {
    const base: React.CSSProperties = { display: "none", transform: P0.tf, opacity: 1, filter: "none", zIndex: 0, transition: "none", boxShadow: "none" };
    if (anim && (e.key === anim.from || e.key === anim.to)) {
      const mv = moves[anim.kind], isFrom = e.key === anim.from, side = isFrom ? mv.from : mv.to;
      const pose = anim.phase === "run" ? side.b : side.a;
      return { display: "block", transform: pose.tf, opacity: pose.op, filter: pose.flt === "brightness(1)" ? "none" : pose.flt,
        zIndex: (isFrom ? mv.fromTop : !mv.fromTop) ? 3 : 2, transition: anim.phase === "run" ? side.tr : "none", boxShadow: side.sh || "none" };
    }
    if (!anim && e.key === top.key) return { ...base, display: "block", zIndex: 1 };
    return base;
  };

  // The tab bar hides while a sheet (the game, sign-in, the paywall) is open anywhere in this tab's stack.
  const landing = anim && (anim.kind === "pop" || anim.kind === "down") ? stack.slice(0, stack.findIndex((x) => x.key === anim.to) + 1) : stack;
  const showBar = !landing.some((x) => x.modal);

  const api = useMemo<Nav>(() => ({ tab: st.tab, top, depth, push, replace, back, dismiss, switchTab }),
    [st.tab, top, depth, push, replace, back, dismiss, switchTab]);

  return (
    <NavCtx.Provider value={api}>
      <div className="stage" style={{ background: anim && (anim.kind === "up" || anim.kind === "down") ? "var(--ink)" : "var(--bg)" }} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        {all.map((e) => (
          <section key={e.key} className={`screen${e.modal ? " modal" : ""}`} style={styleOf(e)}
            aria-hidden={e.key !== top.key || undefined} inert={e.key !== top.key && !(anim && e.key === anim.to) ? true : undefined}
            ref={(el) => { if (el) els.current.set(e.key, el); else els.current.delete(e.key); }}>
            <EntryCtx.Provider value={e}>{render(e)}</EntryCtx.Provider>
          </section>
        ))}
      </div>
      {tabBar(st.tab, !!showBar, switchTab)}
    </NavCtx.Provider>
  );
}
