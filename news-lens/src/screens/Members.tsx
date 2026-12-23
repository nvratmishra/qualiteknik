import { useEffect, useMemo, useState } from "react";
import { dayLabel, REGION_ORDER, regionColor } from "../lib";
import { forgetReads, getApp, setWaitlisted, useLocal } from "../store";
import { archiveList, forgetRemoteReads, joinWaitlist, myReads, useAccount, type ArchiveRow, type RemoteRead } from "../supa";
import { useNav } from "../nav";
import type { ReadRec } from "../types";
import { Bar, Ed, EdFace, Icon, initials, TopBar, useEdition } from "../ui";

const PERKS = [
  ["Every past edition", "Replay any game from the archive, and reread every comparison."],
  ["Two streak freezes a month", "Miss a morning without losing your streak."],
  ["Your weekly blind-spot report", "Ed shows which parts of the world's press you've been missing, across all your devices."],
  ["New features first", "Try new lenses and games before anyone else."],
];

/** The paywall. Payments aren't switched on yet, so this collects a founding-members list. */
export function Paywall() {
  const nav = useNav();
  const { session, stats } = useAccount();
  const [email, setEmail] = useState(getApp().waitlisted || session?.user.email || "");
  const [state, setState] = useState<"idle" | "busy" | "done">(getApp().waitlisted ? "done" : "idle");
  const [err, setErr] = useState("");
  if (stats?.member) return <Member />;
  const join = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setErr(""); setState("busy");
    try { await joinWaitlist(email); setWaitlisted(email.trim().toLowerCase()); setState("done"); }
    catch (x) { setErr((x as Error).message); setState("idle"); }
  };
  return (
    <div className="scroll">
      <TopBar close right={!session ? <button type="button" className="linkish" onClick={() => nav.push({ name: "signin", why: "member" })}>Already a member?</button> : undefined} />
      <div className="pad paywall">
        <div className="pw-head"><EdFace size={56} /><span className="pressbadge">MEMBER DESK</span></div>
        <h1>See every edition, not just today's</h1>
        <ul className="perks">{PERKS.map(([t, s]) => <li key={t}><Icon name="check" size={20} /><span><b>{t}</b><small>{s}</small></span></li>)}</ul>
        <div className="plans">
          <div className="plan on"><span className="label">Founding member</span><b>Price set at launch</b><small>Founding members get the best price we'll ever offer.</small></div>
        </div>
        {state === "done" ? (
          <Ed mood="ok"><p className="line1">You're on the founding list{getApp().waitlisted ? ` as ${getApp().waitlisted}` : ""}. You'll hear first, before anyone else can join.</p></Ed>
        ) : (
          <form className="form" onSubmit={join}>
            <label htmlFor="wem">Email for the founding list</label>
            <input id="wem" type="email" inputMode="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={(ev) => setEmail(ev.target.value)} />
            <button type="submit" className="btn primary big" disabled={state === "busy"}>{state === "busy" ? "Adding you…" : "Join the founding list"}</button>
            {err && <p className="err" role="alert">{err}</p>}
          </form>
        )}
        <p className="fine center">The front page, every story comparison, the daily game, streaks and the friends leaderboard stay free.</p>
      </div>
    </div>
  );
}

/** What a member gets. */
export function Member() {
  const nav = useNav();
  const { session, profile, stats } = useAccount();
  if (!stats?.member) return (
    <div className="scroll"><TopBar /><div className="pad"><Ed><p className="line1">This is the members' desk. You're not on the list yet.</p></Ed>
      <button type="button" className="btn primary big" onClick={() => nav.push({ name: "paywall" })}>See what members get</button></div></div>);
  return (
    <div className="scroll">
      <TopBar title="Member desk" />
      <div className="pad">
        <section className="pass member">
          <div className="pass-head"><span>PRESS PASS · MEMBER</span></div>
          <div className="member-who"><span className="av big">{initials(profile?.display_name || "", session?.user.email)}</span>
            <div><p className="title">{profile?.display_name || "Member"}</p><p className="fine">Streak freezes left this month: {stats.freezes_left}</p></div></div>
        </section>
        <WeeklyReport />
        <div className="tiles2">
          <button type="button" className="tile" onClick={() => nav.push({ name: "archive" })}><span className="sw" style={{ background: "var(--blue)" }} /><b>Game archive</b><small>Every past edition</small></button>
          <button type="button" className="tile" onClick={() => nav.push({ name: "mix" })}><span className="sw" style={{ background: "var(--a5)" }} /><b>Reading mix</b><small>Across all your devices</small></button>
        </div>
      </div>
    </div>
  );
}

function WeeklyReport() {
  const e = useEdition();
  const nav = useNav();
  const [reads, setReads] = useState<RemoteRead[] | null>(null);
  useEffect(() => { myReads(7).then(setReads).catch(() => setReads([])); }, []);
  if (!reads) return null;
  const reg: Record<string, number> = {};
  reads.forEach((r) => Object.entries(r.region || {}).forEach(([k, v]) => { reg[k] = (reg[k] || 0) + v; }));
  const total = Object.values(reg).reduce((a, b) => a + b, 0);
  const least = REGION_ORDER.slice().sort((a, b) => (reg[a] || 0) - (reg[b] || 0))[0];
  const most = REGION_ORDER.slice().sort((a, b) => (reg[b] || 0) - (reg[a] || 0))[0];
  const suggest = e.stories.filter((s) => s.regions.includes(least)).sort((a, b) =>
    b.articles.filter((x) => x.region === least).length - a.articles.filter((x) => x.region === least).length)[0];
  return (
    <section className="card">
      <p className="label">Your blind spot this week</p>
      {reads.length === 0 ? <p className="fine">Read a few stories this week and Ed will tell you whose press you've been missing.</p> : (
        <>
          <p>You opened {reads.length} {reads.length === 1 ? "story" : "stories"}. Most of the coverage came from <b>{most}</b>; you saw least from <b>{least}</b>{total ? ` (${Math.round((100 * (reg[least] || 0)) / total)}%)` : ""}.</p>
          {suggest && <button type="button" className="rowlink" onClick={() => nav.push({ name: "story", sid: suggest.sid })}><span><b>{suggest.title}</b><small>The story in this edition with the most from {least}</small></span><Icon name="chev" /></button>}
        </>)}
    </section>
  );
}

/** Members: every saved edition. */
export function Archive() {
  const nav = useNav();
  const { stats } = useAccount();
  const [rows, setRows] = useState<ArchiveRow[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { archiveList().then(setRows).catch((x) => setErr((x as Error).message)); }, []);
  if (!stats?.member) return <Paywall />;
  return (
    <div className="scroll">
      <TopBar title="Archive" />
      <div className="pad">
        <h1 className="hl">Past editions</h1>
        {err && <p className="err">{err}</p>}
        {rows === null && !err ? <p className="fine">Loading…</p> : rows && rows.length === 0 ? <p className="fine">The archive starts with the first edition saved after you joined. Check back tomorrow.</p> : null}
        <ul className="archive">
          {(rows || []).map((r) => (
            <li key={r.run}>
              <span><b>{dayLabel(r.day, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</b><small>{r.stories} stories · {r.rounds} rounds</small></span>
              {r.rounds > 0 && <button type="button" className="btn small primary" onClick={() => nav.push({ name: "round", run: r.run })}>Play</button>}
            </li>))}
        </ul>
      </div>
    </div>
  );
}

/** Whose press you've been reading: this phone's history, plus the account's when signed in. */
export function Mix() {
  const e = useEdition();
  const nav = useNav();
  const { play } = useLocal();
  const { session } = useAccount();
  const [remote, setRemote] = useState<RemoteRead[]>([]);
  useEffect(() => { if (session) myReads(90).then(setRemote).catch(() => undefined); }, [session]);
  const reads: ReadRec[] = useMemo(() => {
    const byKey = new Map<string, ReadRec>();
    Object.entries(play.read || {}).forEach(([sid, r]) => byKey.set(r.day + sid, r));
    remote.forEach((r) => { const day = r.run.slice(0, 10); if (!byKey.has(day + r.sid)) byKey.set(day + r.sid, { title: r.title, day, own: r.own, region: r.region, side: r.side }); });
    return [...byKey.values()];
  }, [play.read, remote]);
  const sum = (key: "region" | "own" | "side") => reads.reduce((acc, r) => { Object.entries(r[key] || {}).forEach(([k, v]) => { acc[k] = (acc[k] || 0) + v; }); return acc; }, {} as Record<string, number>);
  const reg = sum("region"), own = sum("own"), side = sum("side");
  const least = REGION_ORDER.slice().sort((a, b) => (reg[a] || 0) - (reg[b] || 0))[0];
  const unread = e.stories.filter((s) => !(play.read || {})[s.sid]);
  const burst = least ? unread.slice().sort((a, b) =>
    b.articles.filter((x) => x.region === least).length / b.articles.length - a.articles.filter((x) => x.region === least).length / a.articles.length)[0] : null;
  const ownName = (k: string) => ({ state: "State-run", public: "Public broadcaster", private: "Private", nonprofit: "Nonprofit" } as Record<string, string>)[k] || k;
  const sideColor = (k: string) => ({ left: "var(--l-left)", centre: "var(--l-centre)", right: "var(--l-right)" } as Record<string, string>)[k];
  const sideName = (k: string) => ({ left: "Left-leaning", centre: "Centre", right: "Right-leaning" } as Record<string, string>)[k];
  return (
    <div className="scroll">
      <TopBar title="My reading mix" />
      <div className="pad">
        <h1 className="hl">{reads.length ? "Whose coverage you've been reading" : "Nothing read yet"}</h1>
        <p className="fine">{reads.length
          ? `Across the ${reads.length} ${reads.length === 1 ? "story" : "stories"} you opened${session ? " on your devices" : " on this phone"}, this is where the coverage came from.${session ? "" : " It is kept on this phone only."}`
          : "Open a few stories and come back: this page shows whose press you have been seeing, by region, ownership and lean."}</p>
        {reads.length > 0 && (
          <>
            <section className="card"><p className="label">By region</p><Bar counts={reg} colorOf={regionColor} nameOf={(k) => k} /></section>
            <section className="card"><p className="label">By who owns the news source</p><Bar counts={own} colorOf={(k) => `var(--o-${k})`} nameOf={ownName} /></section>
            <section className="card"><p className="label">By lean, where news sources have an agreed label</p><Bar counts={side} colorOf={sideColor} nameOf={sideName} />
              <p className="fine">Most news sources outside the US and UK have no left or right label, so this covers only part of what you read.</p></section>
          </>)}
        {burst && reads.length > 0 && (
          <section className="card burst"><p className="label">Burst your bubble</p><p>You've seen least from <b>{least}</b>. This story has the most coverage from there:</p>
            <button type="button" className="rowlink" onClick={() => nav.push({ name: "story", sid: burst.sid })}><span><b>{burst.title}</b></span><Icon name="chev" /></button></section>)}
        {reads.length > 0 && <button type="button" className="linkish" onClick={() => { forgetReads(); void forgetRemoteReads(); setRemote([]); }}>Forget my reading history</button>}
      </div>
    </div>
  );
}
