import { useEffect, useRef, useState } from "react";
import { BETS, cname, isDone, kind, pic, pts, safeUrl, SANCTION_NOTE, signed, total, worth, accent } from "../lib";
import { SAY, TEASE, WARTEASE } from "../ed";
import { gameFor, setGame, useLocal } from "../store";
import { recordPlay } from "../supa";
import { useNav } from "../nav";
import type { RoundOption } from "../types";
import { Board, confetti, Ed, Flag, haptic, Icon, SpinGlobe, Tiles, useGame, useInline } from "../ui";

function Marked({ o }: { o: RoundOption }) {
  const [a, b] = o.mark || [0, 0], t = o.title;
  return b > a ? <>{t.slice(0, a)}<mark>{t.slice(a, b)}</mark>{t.slice(b)}</> : <>{t}</>;
}

export default function RoundScreen({ at, run }: { at?: number; run?: string }) {
  const e = useGame();
  const nav = useNav();
  useLocal();
  const R = e.rounds.length;
  const g = gameFor(e);
  const firstOpen = g.picks.findIndex((p) => p === null);
  const [cur, setCur] = useState(() => (at !== undefined ? at : firstOpen < 0 ? 0 : firstOpen));
  const [fresh, setFresh] = useState(false);
  const [dir, setDir] = useState<"next" | "none">("none");
  const live = useRef<HTMLParagraphElement>(null);
  const edRef = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const r = e.rounds[cur];
  const s = e.stories.find((x) => x.sid === r?.sid);
  const inline = useInline(s || e.stories[0]);
  useEffect(() => { scroller.current?.scrollTo({ top: 0 }); }, [cur]);

  if (!R || !r) return (
    <div className="scroll"><header className="hud"><button type="button" className="iconbtn" aria-label="Close" onClick={nav.dismiss}><Icon name="close" /></button></header>
      <div className="pad"><Ed><p className="line1">No game in this edition. Stories about deaths are never turned into rounds, and some days that leaves nothing fit to play.</p></Ed></div></div>
  );

  const pick = g.picks[cur], shown = pick !== null, m = r.options[r.answer], right = shown && pick === r.answer;
  const bet = g.bets[cur], hint = g.hints[cur], p = pts(g, e.rounds, cur), last = cur === R - 1;

  const choose = (i: number) => {
    if (g.picks[cur] !== null) return;
    const next = { ...g, picks: g.picks.map((x, k) => (k === cur ? i : x)) };
    setGame(e, next);
    setFresh(true);
    const ok = i === r.answer;
    if (live.current) live.current.textContent = `${ok ? "Correct." : "Wrong."} Written in ${cname(m.country)}, by ${m.outlet}. ${signed(pts(next, e.rounds, cur))} points.`;
    if (ok) confetti(g.bets[cur] === 3 ? 44 : 16);
    haptic(ok ? 30 : [40, 60, 40]);
    requestAnimationFrame(() => edRef.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" }));
    if (isDone(next, e.rounds)) void recordPlay(e, next);
  };
  const setBet = (k: number) => setGame(e, { ...g, bets: g.bets.map((x, i) => (i === cur ? k : x)) });
  const useHint = () => setGame(e, { ...g, hints: g.hints.map((x, i) => (i === cur ? true : x)) });
  const goNext = () => {
    if (last || isDone(g, e.rounds) && g.picks.slice(cur + 1).every((x) => x !== null)) { nav.replace({ name: "result", run }); return; }
    setFresh(false);
    setDir("next");
    setCur(cur + 1);
  };

  return (
    <div className="scroll game" ref={scroller}>
      <header className="hud">
        <button type="button" className="iconbtn" aria-label="Close the game" onClick={nav.dismiss}><Icon name="close" /></button>
        <p className="label">Round {cur + 1}/{R}</p>
        <span className="purse" aria-label="Points so far">{total(g, e.rounds)} pts</span>
        <Tiles picks={g.picks} answers={e.rounds.map((x) => x.answer)} bets={g.bets} active={cur} />
      </header>
      <p className="sr" aria-live="polite" ref={live} />

      <div key={cur} className={`round-body${dir === "next" ? " enter" : ""}`}>
        {s && (pic(s).length
          ? <div className="poster" style={{ ["--acc" as string]: accent(cur) }}><div className="art" aria-hidden="true">{pic(s).map((x, i) => <span key={i}>{x}</span>)}</div>
            <div className="cap"><p className="label">The news{r.enemy >= 2 && <span className="tag">Enemy lines</span>}</p><p>{s.title}</p></div></div>
          : <div className="newsline"><p className="label">The news{r.enemy >= 2 && <span className="tag">Enemy lines</span>}</p><p>{s.title}</p></div>)}

        <article className={`postcard${shown ? " stamped" : ""}${shown && !right && fresh ? " shake" : ""}`} style={{ ["--acc" as string]: accent(cur) }}>
          <div className="airmail" />
          <p className="label">One real headline</p>
          <p className="hl">{shown || hint ? <Marked o={m} /> : m.title}</p>
          <div className="foot">
            {shown
              ? <p className="by"><b>{m.outlet}</b><span>{kind(m)}{m.sanctioned ? ", under EU and Canadian sanctions" : ""}</span></p>
              : <p className="by"><span>Source hidden</span></p>}
            <div className={`stamp${shown ? "" : " blank"}`}><small>Written in</small>{shown && <Flag c={m.country} />}<b>{shown ? cname(m.country) : "?"}</b></div>
          </div>
        </article>

        {!shown && (hint
          ? <p className="hinted">Ed's red pen: the marked words are the ones he'd circle. This round now pays half.</p>
          : <button type="button" className="hintbtn" onClick={useHint} data-tip="Ed circles the words that give it away. The round then pays half.">Stuck? Borrow Ed's red pen (round pays half)</button>)}

        <div ref={edRef} tabIndex={-1}>
          {shown
            ? <Ed mood={right ? "ok" : "bad"}>
                <p className="line1">{SAY[(right ? "ok" : "no") + bet][cur % 5]}{right && hint ? " You did need my red pen, mind." : ""}</p>
                {r.tell && <p className="tell">{r.tell}</p>}
                <span className={`pts ${p > 0 ? "ok" : p < 0 ? "bad" : "nil"}`}>{signed(p)} pts</span>
              </Ed>
            : <Ed><p className="line1">{(r.enemy >= 2 ? WARTEASE : TEASE)[cur % 5]}</p></Ed>}
        </div>

        <div className={`globe-stage${shown ? (right ? " ok" : " bad") : ""}`}>
          <SpinGlobe size={150} target={shown ? (e.places[m.country] as [number, number] | undefined) || null : null}
            label={shown ? `The globe stops on ${cname(m.country)}` : undefined} />
          <div className="gs-text">
            {shown
              ? <><p className="label">{right ? "Right! Written in" : "Not quite. Written in"}</p>
                <h2 className="ask"><Flag c={m.country} />{cname(m.country)}</h2>
                <p className="fine">by {m.outlet} · {kind(m)}</p></>
              : <><p className="label">Spin the globe</p><h2 className="ask">Where was this written?</h2>
                <p className="fine">Pick one of the three countries below, or tap it on the map.</p></>}
          </div>
        </div>
        <Board r={r} s={s} pick={pick} onPick={choose} />

        {shown ? (
          <>
            <h3 className="sub">Same news, three datelines</h3>
            <div className="answers">
              {r.options.map((o, i) => {
                const cls = i === r.answer ? "ok" : i === pick ? "bad" : "off", url = o.sanctioned ? "" : safeUrl(o.link);
                const note = i === r.answer ? (right ? "your pick, correct" : "the answer") : i === pick ? "your pick" : "";
                return (
                  <div key={i} className={`dateline ${cls}`}>
                    <p className="head"><span className="badge">{i + 1}</span><Flag c={o.country} />{cname(o.country)}{note && <span className="note">{note}</span>}</p>
                    <p className="who">{o.outlet} · {kind(o)}</p>
                    <p className="hl2"><Marked o={o} /></p>
                    {o.sanctioned && <p className="withheld">{SANCTION_NOTE}</p>}
                    {url && <a href={url} target="_blank" rel="noopener">Read the article</a>}
                  </div>);
              })}
            </div>
            {r.why.length > 0 && s && (
              <section className="why">
                <p className="label">What the full comparison found</p>
                <ul>{r.why.map((w, i) => <li key={i}>{inline(w, `w${i}`)}</li>)}</ul>
                <p className="fine">Yellow marks the words the comparison picked out. Tap a name to see who wrote it.</p>
              </section>)}
          </>
        ) : (
          <>
            <div className="bets">
              <p className="label" id="betlabel">How sure are you?</p>
              <div className="betchips" role="group" aria-labelledby="betlabel">
                {BETS.map((b) => (
                  <button key={b.k} type="button" className="betchip" aria-pressed={bet === b.k} onClick={() => setBet(b.k)}>
                    <b>{b.name}</b><small>{signed(worth(g, cur) * b.k)} / {b.k === 1 ? "0" : signed(-50 * (b.k - 1))}</small>
                  </button>))}
              </div>
            </div>
            <div className="tickets">
              {r.options.map((o, i) => (
                <button key={i} type="button" className="ticket" style={{ animationDelay: `${i * 70}ms` }} onClick={() => choose(i)}
                  data-tip={`Guess ${cname(o.country)}`}><span className="badge">{i + 1}</span><Flag c={o.country} /><span className="tk-name">{cname(o.country)}</span><Icon name="chev" size={18} /></button>))}
            </div>
          </>
        )}
      </div>

      {shown && (
        <div className="dock">
          {s && <button type="button" className="btn ghost" onClick={() => nav.push({ name: "story", sid: r.sid, run })} data-tip="See how the whole world told this story">Full picture</button>}
          <button type="button" className="btn go" onClick={goNext}>{last || isDone(g, e.rounds) && g.picks.slice(cur + 1).every((x) => x !== null) ? "Face Ed's verdict" : "Next headline"} <Icon name="chev" size={18} /></button>
        </div>
      )}
    </div>
  );
}
