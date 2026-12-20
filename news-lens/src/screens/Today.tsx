import { useMemo, useState } from "react";
import { ageInDays, accent, blindspot, countries, dayLabel, isDone, keyLine, mix, pct, pic, REGION_ORDER, storyMatches, total } from "../lib";
import { edGreeting, verdict } from "../ed";
import { gameFor, localStreak, useLocal } from "../store";
import { useAccount } from "../supa";
import { useNav } from "../nav";
import type { Story } from "../types";
import { Ed, Globe, Icon, Tiles, useEdition, useInline } from "../ui";
import { Coverage, CoverageKey } from "../coverage";

const EMPTY: Story = { id: "", sid: "", title: "", body: "", articles: [], involved: [], regions: [], outlets: 0 };

export function StoryCard({ s, i, onOpen, tag }: { s: Story; i: number; onOpen: () => void; tag?: string }) {
  const { play } = useLocal();
  const p = pic(s);
  return (
    <button type="button" className="slip" onClick={onOpen}>
      <span className="slip-top">
        {p.length > 0 && <span className="pic" style={{ ["--acc" as string]: accent(i) }} aria-hidden="true">{p.slice(0, 2).join("")}</span>}
        <span className="hl">{s.title}</span>
        <span className="count"><b>{s.articles.length}</b><small>articles</small></span>
      </span>
      <span className="meta">
        {s.outlets} outlets · {countries(s).length} countries
        {tag && <> · <span className="tag-follow">{tag}</span></>}
        {play.read[s.sid] && <> · <span className="tick">read</span></>}
      </span>
      <Coverage s={s} />
    </button>
  );
}

export function GameCard() {
  const e = useEdition();
  const nav = useNav();
  const { stats } = useAccount();
  useLocal();
  const g = gameFor(e), R = e.rounds.length;
  if (!R) return null;
  const n = g.picks.filter((p) => p !== null).length, fin = isDone(g, e.rounds);
  const streak = stats ? stats.streak : localStreak(e.run);
  return (
    <section className="gamecard">
      <div className="gc-top">
        <Globe />
        <div>
          <p className="label">Today's game · 2 minutes</p>
          <h2><mark>Spin</mark> the globe</h2>
          {streak > 1 && <p className="streakline"><Icon name="flame" size={16} /> {streak}-edition streak</p>}
        </div>
      </div>
      {fin
        ? <><p className="gc-line">Today you were <b>{verdict(e, g)[0]}</b>: {total(g, e.rounds)} points.</p>
          <Tiles picks={g.picks} answers={e.rounds.map((r) => r.answer)} bets={g.bets} big /></>
        : <p className="gc-line">{n ? `Round ${n + 1} of ${R} is waiting. Ed is tapping his pen.` : "Five real headlines, source hidden. Guess which country wrote each one, bet on it, and let Ed judge you."}</p>}
      <button type="button" className="btn primary big" onClick={() => nav.push(fin ? { name: "result" } : { name: "round" })}>
        {fin ? "See my press pass" : n ? "Carry on" : `Play today's ${R === 5 ? "five" : R}`}
      </button>
    </section>
  );
}

export default function Today() {
  const e = useEdition();
  const nav = useNav();
  const { app } = useLocal();
  const { stats } = useAccount();
  const [q, setQ] = useState("");
  const [region, setRegion] = useState("");
  const lead = e.stories[0];
  const inline = useInline(lead || EMPTY);
  const day = e.run.slice(0, 10), age = ageInDays(day);
  const outlets = useMemo(() => new Set(e.stories.flatMap((s) => s.articles.map((a) => a.outlet))).size, [e]);
  const nations = useMemo(() => new Set(e.stories.flatMap((s) => s.articles.map((a) => a.country))).size, [e]);
  const g = gameFor(e), played = isDone(g, e.rounds);
  const streak = stats ? stats.streak : localStreak(e.run);
  const mine = app.follows.length ? e.stories.map((s) => [s, storyMatches(s, app.follows)] as const).filter(([, m]) => m) : [];
  const filtering = !!(q || region);
  const matches = (s: Story) => {
    if (region && pct(mix(s.articles).region[region] || 0, s.articles.length) < 25) return false;
    if (!q) return true;
    const hay = (s.title + " " + s.articles.map((a) => `${a.outlet} ${a.country} ${a.title || a.quote || ""}`).join(" ")).toLowerCase();
    return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
  };
  const list = filtering ? e.stories.filter(matches) : e.stories.slice(1);
  const regions = REGION_ORDER.filter((r) => e.stories.some((s) => pct(mix(s.articles).region[r] || 0, s.articles.length) >= 25));
  const open = (s: Story) => nav.push({ name: "story", sid: s.sid });

  return (
    <div className="scroll">
      <div className="ticker" aria-hidden="true"><span>{"Same news · different planet · ".repeat(4)}</span><span>{"Same news · different planet · ".repeat(4)}</span></div>
      <header className="mast">
        <p className="brand">News <mark>Lens</mark></p>
        <p className="label">{dayLabel(day, { weekday: "short", day: "numeric", month: "short" })}</p>
      </header>
      {age > 1 && (
        <p className="stale" role="status">This is the latest edition, from {dayLabel(day, { day: "numeric", month: "long" })}. A new one usually lands at 6:30 AM Pacific.</p>
      )}
      <p className="dek">One story, the whole world's press. {e.stories.length} stories from {outlets} {e.followed ? `of the ${e.followed.outlets} outlets we follow` : "outlets"}, in {nations} countries.</p>
      <Ed size={40}><p className="line1">{edGreeting(e.stories.length, played, streak)}</p></Ed>

      {lead && (
        <article className="lead" style={{ ["--acc" as string]: accent(0) }}>
          {pic(lead).length > 0 && <div className="art" aria-hidden="true">{pic(lead).map((x, i) => <span key={i}>{x}</span>)}</div>}
          <div className="lead-in">
            <p className="label">Today's top story</p>
            <h1>{lead.title}</h1>
            <p className="meta">{lead.articles.length} articles · {lead.outlets} outlets · {countries(lead).length} countries</p>
            {keyLine(lead) && <p className="split"><b>Where they split:</b> {inline(keyLine(lead), "lead")}</p>}
            <Coverage s={lead} />
            <button type="button" className="btn big" onClick={() => open(lead)}>See how the world told it <Icon name="chev" size={18} /></button>
          </div>
        </article>
      )}

      <GameCard />

      {mine.length > 0 && (
        <section className="block">
          <h2>For you</h2>
          <p className="fine">Stories about places you follow.</p>
          <div className="slips">{mine.map(([s, m]) => <StoryCard key={s.sid} s={s} i={e.stories.indexOf(s)} tag={m || undefined} onOpen={() => open(s)} />)}</div>
        </section>
      )}

      {e.stories.some(blindspot) && (
        <section className="block blind">
          <h2>Blindspots</h2>
          <p className="fine">Stories one part of the world's press barely touched.</p>
          <ul className="minis">
            {e.stories.filter(blindspot).map((s) => (
              <li key={s.sid}><button type="button" className="slip mini" onClick={() => open(s)}><span className="bs">{blindspot(s)}</span><span className="hl">{s.title}</span></button></li>
            ))}
          </ul>
        </section>
      )}

      <CoverageKey />

      <section className="block">
        <h2>More from today</h2>
        <label className="search"><Icon name="search" size={18} /><span className="sr">Search today's stories</span>
          <input type="search" placeholder="Search stories, outlets or countries" value={q} onChange={(ev) => setQ(ev.target.value)} /></label>
        <div className="chips" role="group" aria-label="Stories big in">
          {["", ...regions].map((r) => (
            <button key={r || "all"} type="button" className="chip" aria-pressed={region === r} onClick={() => setRegion(r)}>{r || "All"}</button>
          ))}
        </div>
        <div className="slips">
          {list.length ? list.map((s) => <StoryCard key={s.sid} s={s} i={e.stories.indexOf(s)} onOpen={() => open(s)} />) : <p className="fine">No story matches.</p>}
        </div>
      </section>

      <footer className="about">
        <p>News Lens follows {e.followed ? `${e.followed.outlets} news outlets in ${e.followed.countries} countries (${e.followed.english} of them in English, the language the stories use)` : "about 136 news outlets around the world"}. An outlet shows up in an edition only when it covered one of that edition's stories: today that's {outlets}.</p>
        <p>How it works: articles from these outlets are grouped into stories by the words they share. An AI model compares how they covered each story, using only their headlines and summaries. Every quoted phrase is checked against the article it cites, and every outlet named is checked too; anything flagged is rewritten or held back.</p>
        <p>The game picks headlines containing a phrase the comparison quoted, from three countries, copied exactly from each outlet's news feed. Stories about deaths are never turned into rounds.</p>
        <p>Ed is a made-up character. His reactions are stock lines. His one remark per round about the headlines was written by an AI model, and every phrase he quotes is checked against the headlines shown. He teases the wording and the player, never the people in the news.</p>
        <p>Ownership and lean labels are early and may change. Headlines belong to their publishers; tap one to read the original. RT and TASS are Russian state media under sanctions in the EU and Canada. Their headlines are quoted here for comparison, labelled, and never linked.</p>
        <p>Stories grouped and written {e.exported.replace("T", " at ")}, Pacific time.</p>
      </footer>
    </div>
  );
}
