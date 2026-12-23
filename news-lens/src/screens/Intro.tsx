import { useEffect, useRef, useState } from "react";
import { mainCountry, NEWS_LIMIT } from "../lib";
import { setSeenWelcome } from "../store";
import { useNav } from "../nav";
import { Ed, Genre, Icon, RankBadge, SpinGlobe, useEdition } from "../ui";

/** The introduction: shown once on a first visit, and from "What is News Lens?" any time after. */
export default function Intro() {
  const e = useEdition();
  const nav = useNav();
  const pages = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const sources = e.followed?.outlets || 136, nations = e.followed?.countries || 46;
  const top = Math.min(e.stories.length || NEWS_LIMIT, NEWS_LIMIT), first = e.stories[0];
  useEffect(() => { setSeenWelcome(); }, []);

  const go = (i: number) => {
    const el = pages.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const onScroll = () => {
    const el = pages.current;
    if (el) setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };
  const last = at === 2;

  return (
    <div className="intro">
      <header className="intro-top">
        <p className="brand small">News <mark>Lens</mark></p>
        <button type="button" className="linkish" onClick={nav.dismiss} data-tip="Close the introduction and start reading">Skip</button>
      </header>
      <div className="intro-pages" ref={pages} onScroll={onScroll}>
        <section className="intro-page" aria-label="1 of 3">
          <SpinGlobe size={190} />
          <h1>One story.<br />The whole world's press.</h1>
          <p className="dek">Every two hours, News Lens groups the news from {sources} news sources in {nations} countries into the top {top} stories, and shows how each part of the world told them.</p>
        </section>
        <section className="intro-page" aria-label="2 of 3">
          <div className="intro-sample" aria-hidden="true">
            <RankBadge n={1} c={first ? mainCountry(first) : null} big />
            <div><Genre t={first?.topic || "Politics"} big /><p className="hl">{first?.title || "Today's top story"}</p></div>
          </div>
          <h1>See who's telling it, and how</h1>
          <ul className="intro-list">
            <li><b>Ranked 1 to {top}</b> by how widely each story is covered and how fast it is growing. The flag is the country it's most about; the colour is its topic.</li>
            <li><b>Where the articles came from</b>, who owns those news sources (state-run, public, private or nonprofit) and which way they lean.</li>
            <li><b>Where they split</b>: what some put first and others left out, with every quote checked against the article it comes from.</li>
          </ul>
        </section>
        <section className="intro-page" aria-label="3 of 3">
          <SpinGlobe size={170} target={at === 2 ? [78, 22] : null} label="A globe spinning to India" />
          <h1>Then play Spin the Globe</h1>
          <p className="dek">Each morning: five real headlines with the source hidden. Guess which country's press wrote each one, bet on how sure you are, and keep your streak going.</p>
          <Ed size={36}><p className="line1">I'm Ed, the night editor. I'll be judging you.</p></Ed>
        </section>
      </div>
      <footer className="intro-foot">
        <div className="intro-dots" role="tablist" aria-label="Introduction pages">
          {[0, 1, 2].map((i) => <button key={i} type="button" role="tab" aria-selected={at === i} aria-label={`Page ${i + 1}`} className={at === i ? "on" : ""} onClick={() => go(i)} />)}
        </div>
        {last ? (
          <div className="row2">
            <button type="button" className="btn big" onClick={nav.dismiss} data-tip="Go to today's top stories">Start reading</button>
            <button type="button" className="btn primary big" onClick={() => nav.replace({ name: "round" })} data-tip="Play today's five rounds">Play the game</button>
          </div>
        ) : (
          <button type="button" className="btn primary big" onClick={() => go(at + 1)}>Next <Icon name="chev" size={18} /></button>
        )}
      </footer>
    </div>
  );
}
