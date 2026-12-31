import type { ReactNode } from "react";
import { canon, cname, countries, isTopicFollow, kind, mainCountry, safeUrl, topicFollow } from "./lib";
import { answerQuick, dayKey, READ_GOAL, reading, toggleFollow, useLocal } from "./store";
import type { Article, Story } from "./types";
import { Flag, Icon, RankBadge } from "./ui";
import { blindspotWhy, CoverageMap } from "./coverage";
import { useNav } from "./nav";

/* Cards mixed into the ranked list, one after every 10 stories: a quick "which country's press wrote this?"
   question, a blind spot, a topic or place worth following, and the reading streak. They are planned once per
   list (planFeed), so nothing jumps around while the reader scrolls. */

// The same rule as the game (build_play.py): stories about deaths or injuries are never turned into questions.
const SOBER = /death toll|\bdead\b|\bdies\b|\bdied\b|\bdeaths?\b|killed|\bkills\b|shooting|\bshot\b|massacre|victims?|injur\w*|wounded|car bomb\w*|bombing|critical condition|casualt\w*|hospitali[sz]ed/i;
export function isSober(s: Story): boolean {
  const heads = s.articles.map((a) => a.title || a.quote || "");
  return SOBER.test(s.title) || heads.filter((h) => SOBER.test(h)).length >= 0.25 * Math.max(1, heads.length);
}

/** A small, steady number from text, so a card's choices don't change from one visit to the next. */
function seed(t: string): number {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export interface Quick { key: string; s: Story; a: Article; answer: string; options: string[] }

/** A headline from one of the story's news sources, and three countries that covered the story (one wrote it). */
export function quickFor(s: Story, flags: Record<string, string>): Quick | null {
  if (isSober(s)) return null;
  // Real headlines only (no sanctioned outlets, no translations: the question is about the outlet's own words),
  // from countries we can show a flag for.
  const usable = s.articles.map((a, i) => ({ a, i })).filter(({ a }) => a.title && !a.withheld && !a.original && flags[a.country]);
  const byCountry = new Map<string, number>();
  usable.forEach(({ a }) => byCountry.set(a.country, (byCountry.get(a.country) || 0) + 1));
  if (byCountry.size < 3) return null;
  // Prefer a headline that doesn't name its own country (that would give it away).
  const fair = usable.filter(({ a }) => !new RegExp(`\\b${cname(a.country).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(a.title));
  const pool = fair.length ? fair : usable;
  const pick = pool[seed(s.sid) % pool.length];
  const others = [...byCountry.entries()].filter(([c]) => c !== pick.a.country).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).slice(0, 2).map(([c]) => c);
  const options = [pick.a.country, ...others].sort((x, y) => seed(s.sid + x) - seed(s.sid + y));
  return { key: `${s.sid}:${pick.i}`, s, a: pick.a, answer: pick.a.country, options };
}

export type Slot =
  | { kind: "streak" }
  | { kind: "quick"; q: Quick }
  | { kind: "blind"; s: Story; label: string; why: string }
  | { kind: "follow"; f: string; label: string; n: number; topic: boolean };

/** Which card goes after each 10 stories. slot 0 follows the top 10; slot k follows ranks 10k+1 to 10k+10 below. */
export function planFeed(top: Story[], tail: Story[], follows: string[], flags: Record<string, string>): Slot[] {
  const used = new Set<string>(), out: Slot[] = [];
  const slots = 1 + Math.floor(tail.length / 10);
  const all = [...top, ...tail];
  const windowOf = (k: number) => (k === 0 ? top : tail.slice(10 * (k - 1), 10 * k));
  // Blind spots come from further down the list (not the 10 stories just above or just below the card), so the card
  // points somewhere new; failing that, from higher up.
  const farFrom = (k: number) => [...tail.slice(10 * k + 10), ...(k >= 2 ? tail.slice(0, 10 * (k - 1)) : []), ...(k >= 1 ? top.slice(1) : [])];
  const r = reading();

  const quick = (k: number): Slot | null => {
    for (const s of [...windowOf(k), ...all]) {
      if (used.has(s.sid)) continue;
      const q = quickFor(s, flags);
      if (q) { used.add(s.sid); return { kind: "quick", q }; }
    }
    return null;
  };
  const blind = (k: number): Slot | null => {
    for (const s of farFrom(k)) {
      if (used.has(s.sid)) continue;
      const w = blindspotWhy(s);
      if (w) { used.add(s.sid); return { kind: "blind", s, label: w.label, why: w.why }; }
    }
    return null;
  };
  const followed = new Set(follows.map((f) => (isTopicFollow(f) ? f : canon(f))));
  const follow = (k: number): Slot | null => {
    const win = windowOf(k), topics: Record<string, number> = {}, places: Record<string, number> = {};
    win.forEach((s) => {
      if (s.topic && !followed.has(topicFollow(s.topic))) topics[s.topic] = (topics[s.topic] || 0) + 1;
      const c = mainCountry(s);
      if (c && !followed.has(canon(c))) places[canon(c)] = (places[canon(c)] || 0) + 1;
    });
    const t = Object.entries(topics).sort((x, y) => y[1] - x[1])[0];
    if (t && t[1] >= 2) { followed.add(topicFollow(t[0])); return { kind: "follow", f: topicFollow(t[0]), label: t[0], n: t[1], topic: true }; }
    const p = Object.entries(places).sort((x, y) => y[1] - x[1])[0];
    if (p && p[1] >= 2) { followed.add(p[0]); return { kind: "follow", f: p[0], label: cname(p[0]), n: p[1], topic: false }; }
    return null;
  };

  const ROTA = ["quick", "blind", "follow"] as const;
  for (let k = 0; k < slots; k++) {
    const want = k === 0 ? (r.done ? "quick" : "streak") : k === 6 && !r.done ? "streak" : ROTA[(k - 1) % 3];
    if (want === "streak") { out.push({ kind: "streak" }); continue; }
    const order = want === "quick" ? [quick, blind, follow] : want === "blind" ? [blind, quick, follow] : [follow, quick, blind];
    let got: Slot | null = null;
    for (const f of order) { got = f(k); if (got) break; }
    out.push(got || { kind: "streak" });
  }
  return out;
}

/* The cards ---------------------------------------------------------------------------------------------- */

function QuickCard({ q, open }: { q: Quick; open: (s: Story) => void }) {
  const { app } = useLocal();
  const ans = app.quick[q.key];
  const today = dayKey();
  const mine = Object.values(app.quick).filter((x) => x.day === today);
  const url = safeUrl(q.a.link);
  return (
    <section className="card feedcard quick" aria-label="Quick question">
      <p className="label">Quick one · which country's press wrote this?</p>
      <blockquote className="qhead">{q.a.title}</blockquote>
      <div className="qopts" role="group" aria-label="Pick a country">
        {q.options.map((c) => {
          const state = !ans ? "" : c === q.answer ? " right" : c === ans.pick ? " wrong" : " dim";
          return (
            <button key={c} type="button" className={`qopt${state}`} disabled={!!ans} aria-pressed={ans ? c === ans.pick : undefined}
              onClick={() => answerQuick(q.key, c, c === q.answer)}><Flag c={c} />{cname(c)}{ans && c === q.answer && <Icon name="check" size={16} />}</button>
          );
        })}
      </div>
      {ans && (
        <div className="qres" role="status">
          <p><b>{ans.right ? "Right." : `It was ${cname(q.answer)}.`}</b> {url ? <a href={url} target="_blank" rel="noopener">{q.a.outlet}</a> : q.a.outlet}, {kind(q.a)}.</p>
          <button type="button" className="linkish" onClick={() => open(q.s)}>See how {countries(q.s).length} countries told this story →</button>
          {mine.length > 1 && <p className="fine">Today: {mine.filter((x) => x.right).length} of {mine.length} right.</p>}
        </div>
      )}
    </section>
  );
}

function BlindCard({ s, label, why, open }: { s: Story; label: string; why: string; open: (s: Story) => void }) {
  return (
    <button type="button" className="card feedcard blind" onClick={() => open(s)} data-tip="A story some of the world's press barely covered">
      <span className="label bs">Blind spot</span>
      <span className="bshead">{label}</span>
      <span className="bsrow">{s.rank ? <RankBadge n={s.rank} c={mainCountry(s)} /> : null}<span className="hl">{s.title}</span></span>
      <span className="fine">{why}</span>
      <CoverageMap s={s} label={false} />
      <span className="go">See who covered it, and who didn't <Icon name="chev" size={16} /></span>
    </button>
  );
}

function FollowCard({ f, label, n, topic, dismiss }: { f: string; label: string; n: number; topic: boolean; dismiss: () => void }) {
  const { app } = useLocal();
  const nav = useNav();
  const on = app.follows.includes(f);
  return (
    <section className="card feedcard followcard">
      <p className="label">Make this list yours</p>
      <p><b>{n} of these 10 stories are about {topic ? label.toLowerCase() : label}.</b> Follow {label} and its stories move up "For you". When a big one breaks, you can get an alert.</p>
      {on ? (
        <p className="done"><Icon name="check" size={18} /> Following {label}. <button type="button" className="linkish" onClick={() => nav.switchTab("following")}>See what you follow</button></p>
      ) : (
        <div className="row2">
          <button type="button" className="btn primary" onClick={() => toggleFollow(f)}>{!topic && <Flag c={f} />}Follow {label}</button>
          <button type="button" className="btn" onClick={dismiss}>Not now</button>
        </div>
      )}
    </section>
  );
}

function StreakCard({ next, open }: { next?: Story; open: (s: Story) => void }) {
  useLocal();
  const r = reading();
  const left = READ_GOAL - r.today;
  return (
    <section className={`card feedcard streaknudge${r.done ? " done" : ""}`}>
      <p className="label">Your reading streak</p>
      <div className="streakrow">
        <ReadDots n={r.today} big />
        <p>{r.done
          ? <><b>{r.today} stories today.</b> That's {r.streak} {r.streak === 1 ? "day" : "days"} in a row.</>
          : r.streak
            ? <><b>{r.today} of {READ_GOAL} today.</b> {left} more {left === 1 ? "keeps" : "keep"} your {r.streak}-day streak going.</>
            : <><b>{r.today} of {READ_GOAL} today.</b> Open {READ_GOAL} stories a day to start a reading streak.</>}</p>
      </div>
      {!r.done && next && (
        <button type="button" className="btn primary wide nextup" onClick={() => open(next)}>
          <span>Next: number {next.rank || "–"}</span><span className="t">{next.title}</span>
        </button>
      )}
    </section>
  );
}

/** Three dots for today's 3 stories. */
export function ReadDots({ n, big }: { n: number; big?: boolean }) {
  return (
    <span className={`rdots${big ? " big" : ""}`} aria-hidden="true">
      {[...Array(READ_GOAL)].map((_x, i) => <i key={i} className={i < n ? "on" : ""} />)}
    </span>
  );
}

export function FeedCard({ slot, next, open, dismiss }: { slot: Slot; next?: Story; open: (s: Story) => void; dismiss: () => void }): ReactNode {
  switch (slot.kind) {
    case "quick": return <QuickCard q={slot.q} open={open} />;
    case "blind": return <BlindCard s={slot.s} label={slot.label} why={slot.why} open={open} />;
    case "follow": return <FollowCard f={slot.f} label={slot.label} n={slot.n} topic={slot.topic} dismiss={dismiss} />;
    default: return <StreakCard next={next} open={open} />;
  }
}
