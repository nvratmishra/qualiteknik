import { useEffect, useState } from "react";
import { dayLabel, isDone, total } from "../lib";
import { gameFor, localStreak, useLocal } from "../store";
import { leaderboard, useAccount, type Board } from "../supa";
import { useNav } from "../nav";
import { Ed, Icon, initials, SpinGlobe, Tiles, useGame } from "../ui";

/** The Play tab: today's game, your streak, your friends this week, and the archive. */
export default function Hub() {
  const e = useGame();
  const nav = useNav();
  useLocal();
  const { session, stats, profile } = useAccount();
  const [board, setBoard] = useState<Board[] | null>(null);
  const g = gameFor(e), R = e.rounds.length, fin = isDone(g, e.rounds);
  const n = g.picks.filter((p) => p !== null).length;
  const streak = stats ? stats.streak : localStreak(e.run);

  useEffect(() => {
    if (!session) { setBoard(null); return; }
    leaderboard().then(setBoard).catch(() => setBoard([]));
  }, [session, stats?.games]);

  return (
    <div className="scroll">
      <header className="mast"><p className="brand">Spin the <mark>Globe</mark></p><p className="label">{dayLabel(e.run.slice(0, 10))}</p></header>
      <section className="hub-hero">
        <SpinGlobe size={150} />
        <div className="hub-copy">
          <p className="label">Today's game · {R ? `${R} headlines` : "none today"}</p>
          <h1>Same news.<br />Different countries.</h1>
          <p className="fine">Read one real headline, guess which country's press wrote it, and bet on how sure you are.</p>
        </div>
      </section>
      {R > 0 ? (
        <section className="card hub-play">
          {fin ? <Tiles picks={g.picks} answers={e.rounds.map((r) => r.answer)} bets={g.bets} big /> : null}
          <p className="gc-line">{fin ? `Done for today: ${total(g, e.rounds)} points.` : n ? `Round ${n + 1} of ${R} is waiting.` : "Ed has five headlines on his desk. Ready?"}</p>
          <button type="button" className="btn primary big" onClick={() => nav.push(fin ? { name: "result" } : { name: "round" })}
            data-tip={fin ? "See today's score and your press pass" : "Five headlines, source hidden: guess the country"}>{fin ? "See my press pass" : n ? "Carry on" : "Play"}</button>
        </section>
      ) : (
        <Ed><p className="line1">No game in this edition. I don't make rounds out of stories about deaths, and some days that leaves nothing fit to play.</p></Ed>
      )}

      <section className="card streak-card">
        <div className="streak-num"><Icon name="flame" size={28} /><b>{streak}</b><span>{streak === 1 ? "edition" : "editions"} in a row</span></div>
        {stats ? <p className="fine">Best: {stats.best}. {stats.member ? `Streak freezes left this month: ${stats.freezes_left}.` : "Members get two streak freezes a month."}</p>
          : <p className="fine">Kept on this phone only. <button type="button" className="linkish" onClick={() => nav.push({ name: "signin", why: "streak" })}>Sign in</button> to keep it on any phone and play against friends.</p>}
      </section>

      <section className="block">
        <div className="row-head"><h2>Friends this week</h2>{session && <button type="button" className="linkish" onClick={() => nav.push({ name: "leaderboard" })}>All</button>}</div>
        {!session && (
          <button type="button" className="nudge" onClick={() => nav.push({ name: "signin", why: "friends" })}>
            <b>Play against your friends.</b> Sign in, send them your invite link, and see who reads the world best each week. <Icon name="chev" size={16} />
          </button>)}
        {session && board && board.length <= 1 && (
          <button type="button" className="nudge" onClick={() => nav.push({ name: "leaderboard" })}>
            <b>No friends here yet.</b> Send your invite link and they'll show up here. <Icon name="chev" size={16} />
          </button>)}
        {session && board && board.length > 1 && (
          <ol className="board mini">
            {board.slice(0, 3).map((b, i) => (
              <li key={b.user_id} className={b.is_me ? "me" : ""}>
                <span className="rank">{i + 1}</span><span className="av">{initials(b.is_me ? profile?.display_name || "You" : b.display_name)}</span>
                <span className="nm">{b.is_me ? "You" : b.display_name}</span><span className="pt"><b>{b.week_points}</b><small>{b.streak}-edition streak</small></span>
              </li>))}
          </ol>)}
      </section>

      <section className="block">
        <button type="button" className="rowlink" onClick={() => nav.push(stats?.member ? { name: "archive" } : { name: "paywall" })}>
          <span><b>Past editions</b><small>{stats?.member ? "Replay any game from the archive." : "Members can replay every past game."}</small></span>
          {stats?.member ? <Icon name="chev" /> : <Icon name="lock" />}
        </button>
      </section>
    </div>
  );
}
