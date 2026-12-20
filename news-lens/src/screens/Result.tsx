import { useEffect, useState } from "react";
import { dayLabel, isDone, isRight, pts, score, shareText, signed, the, total } from "../lib";
import { verdict, worstMoment } from "../ed";
import { gameFor, getApp, localStreak, useLocal } from "../store";
import { recordPlay, useAccount } from "../supa";
import { useNav } from "../nav";
import { APP_URL } from "../config";
import { Ed, Flag, Icon, shareOrCopy, Tiles, TopBar, useEdition } from "../ui";

export default function ResultScreen({ run }: { run?: string }) {
  const e = useEdition();
  const nav = useNav();
  const { app } = useLocal();
  const { session, stats } = useAccount();
  const [note, setNote] = useState("");
  const [saveNote, setSaveNote] = useState("");
  const g = gameFor(e), R = e.rounds.length;
  const done = isDone(g, e.rounds);

  useEffect(() => {
    // Make sure a finished game reaches the account (the round screen sends it too; this covers a sign-in in between).
    if (done && session && !getApp().synced[e.run]) {
      void recordPlay(e, g).then((err) => { if (err) setSaveNote(err); });
    }
  }, [done, session, e]);  // eslint-disable-line react-hooks/exhaustive-deps

  if (!done) return (
    <div className="scroll"><TopBar close /><div className="pad"><Ed><p className="line1">Finish the game first. I don't hand out press passes for half a shift.</p></Ed>
      <button type="button" className="btn primary big" onClick={() => nav.replace({ name: "round", run })}>Back to the game</button></div></div>
  );

  const v = verdict(e, g);
  const streak = stats ? stats.streak : localStreak(e.run);
  const url = APP_URL;
  const text = shareText(e, g, v[0], url);
  const share = async () => {
    const r = await shareOrCopy(text);
    setNote(r === "copied" ? "Copied. Paste it into a message." : r === "failed" ? "Couldn't share from here. Try the WhatsApp button." : "");
  };

  return (
    <div className="scroll">
      <TopBar close title={dayLabel(e.run.slice(0, 10), { day: "numeric", month: "short", year: "numeric" })} />
      <div className="pad">
        <section className="result">
          <div className="pass">
            <div className="pass-head"><span>PRESS PASS</span><span>Spin the Globe</span></div>
            <p className="title">{v[0]}</p>
            <p className="big"><b>{total(g, e.rounds)}</b> of {300 * R} points · {score(g, e.rounds)} of {R} right</p>
            <Tiles picks={g.picks} answers={e.rounds.map((r) => r.answer)} bets={g.bets} big />
            <div className="pass-foot">
              <span>{streak > 1 ? `${streak}-edition streak` : "Day one"}</span>
              <span className="accredited">Accredited</span>
            </div>
          </div>
          <Ed mood={score(g, e.rounds) / R >= 0.8 ? "ok" : ""}><p className="line1">{v[1]}</p><p className="tell">{worstMoment(e, g)}</p></Ed>
          <p className="fine center">{streak > 1 ? `${streak} editions in a row. Ed has noticed.` : "Come back for the next edition to start a streak."}</p>
          <div className="row2">
            <button type="button" className="btn primary" onClick={share}><Icon name="share" size={18} /> Share</button>
            <a className="btn wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener"><Icon name="wa" size={18} /> WhatsApp</a>
          </div>
          <p className="fine center" aria-live="polite">{note}</p>
          {!session && (
            <button type="button" className="nudge" onClick={() => nav.push({ name: "signin", why: "streak" })}>
              <b>Keep this streak on any phone.</b> Sign in with your email, no password. <Icon name="chev" size={16} />
            </button>)}
          {saveNote && <p className="fine center">{saveNote}</p>}
          {session && <button type="button" className="btn wide" onClick={() => nav.push({ name: "leaderboard" })}>See where your friends landed</button>}
        </section>

        <section className="block">
          <h2>Your {R === 5 ? "five" : R}</h2>
          <ul className="recap">
            {e.rounds.map((r, i) => {
              const m = r.options[r.answer], ok = isRight(g, e.rounds, i), p = pts(g, e.rounds, i);
              const s = e.stories.find((x) => x.sid === r.sid);
              return (
                <li key={i}>
                  <i className={ok ? "ok" : "bad"} />
                  <p>{s?.title}
                    <small><Flag c={m.country} />Written in {the(m.country)}, by {m.outlet}{ok ? "" : `. You said ${the(r.options[g.picks[i] as number].country)}`}. {["On a hunch", "Sure of it", "Byline on the line"][g.bets[i] - 1]}{g.hints[i] ? ", with the red pen" : ""}.</small>
                    <span className="links">
                      <button type="button" className="linkish" onClick={() => nav.replace({ name: "round", run, at: i })}>See the round</button>
                      {s && <button type="button" className="linkish" onClick={() => nav.push({ name: "story", sid: r.sid, run })}>Full picture</button>}
                    </span>
                  </p>
                  <span className={`rp ${p > 0 ? "ok" : p < 0 ? "bad" : ""}`}>{signed(p)}</span>
                </li>);
            })}
          </ul>
        </section>
        {app.follows.length === 0 && (
          <button type="button" className="nudge" onClick={() => { nav.dismiss(); window.setTimeout(() => nav.switchTab("following"), 520); }}>
            <b>Get tomorrow's game as an alert.</b> Pick places to follow. <Icon name="chev" size={16} />
          </button>)}
        <p className="fine center">Next edition: tomorrow, 6:30 AM Pacific.</p>
      </div>
    </div>
  );
}
