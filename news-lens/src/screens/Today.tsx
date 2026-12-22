import { useMemo, useRef, useState } from "react";
import { ago, ageInDays, accent, blindspot, changeLine, countries, dayLabel, forYou, isDone, isNew, isUpdated, keyLine, mix, pct, pic, REGION_ORDER, storyMatches, total, type Change } from "../lib";
import { edGreeting, verdict } from "../ed";
import { gameFor, localStreak, setOrder, useLocal } from "../store";
import { useAccount } from "../supa";
import { useNav } from "../nav";
import type { Story } from "../types";
import { Ed, Globe, Icon, Tiles, useEdition, useGame, useInline, useUpdates } from "../ui";
import { Coverage, CoverageKey } from "../coverage";

const EMPTY: Story = { id: "", sid: "", title: "", body: "", articles: [], involved: [], regions: [], outlets: 0 };

/** "New" for stories first seen in the last 6 hours, else "Updated 40 min ago" when articles joined in the last 3. */
function Fresh({ s, read }: { s: Story; read: boolean }) {
  if (isNew(s) && !read) return <span className="fresh new">New</span>;
  if (isUpdated(s) && s.updated_at) return <span className="fresh">Updated {ago(s.updated_at)}</span>;
  return null;
}

export function StoryCard({ s, i, onOpen, tag, change }: { s: Story; i: number; onOpen: () => void; tag?: string; change?: Change | null }) {
  const { play } = useLocal();
  const p = pic(s);
  const read = !!play.read[s.sid];
  return (
    <button type="button" className="slip" onClick={onOpen}>
      <span className="slip-top">
        {p.length > 0 && <span className="pic" style={{ ["--acc" as string]: accent(i) }} aria-hidden="true">{p.slice(0, 2).join("")}</span>}
        <span className="hl">{s.title}</span>
        <span className="count"><b>{s.articles.length}</b><small>articles</small></span>
      </span>
      <span className="meta">
        <Fresh s={s} read={read} />
        {s.outlets} outlets · {countries(s).length} countries
        {s.topic && s.topic !== tag && <> · {s.topic}</>}
        {tag && <> · <span className="tag-follow">{tag}</span></>}
        {read && !change && <> · <span className="tick">read</span></>}
      </span>
      {change && <span className="changed"><b>Since you looked:</b> {changeLine(change)}</span>}
      <Coverage s={s} />
    </button>
  );
}

export function GameCard() {
  const e = useGame();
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
  const game = useGame();
  const nav = useNav();
  const { app, play } = useLocal();
  const { stats, session, ready } = useAccount();
  const { pending, apply } = useUpdates();
  const top = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState("");
  const [region, setRegion] = useState("");
  const lead = e.stories[0];
  const inline = useInline(lead || EMPTY);
  const day = e.run.slice(0, 10), age = ageInDays(day);
  const outlets = useMemo(() => new Set(e.stories.flatMap((s) => s.articles.map((a) => a.outlet))).size, [e]);
  const nations = useMemo(() => new Set(e.stories.flatMap((s) => s.articles.map((a) => a.country))).size, [e]);
  const g = gameFor(game), played = isDone(g, game.rounds);
  const streak = stats ? stats.streak : localStreak(game.run);
  const personal = app.follows.length > 0 || Object.keys(play.read || {}).length >= 3;
  const order = personal ? app.order : "top";
  const filtering = !!(q || region);
  const matches = (s: Story) => {
    if (region && pct(mix(s.articles).region[region] || 0, s.articles.length) < 25) return false;
    if (!q) return true;
    const hay = (s.title + " " + (s.topic || "") + " " + s.articles.map((a) => `${a.outlet} ${a.country} ${a.title || a.quote || ""}`).join(" ")).toLowerCase();
    return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
  };
  // The lead and the blindspots are the same for everyone; only the list below is sorted for the reader.
  const rest = filtering ? e.stories.filter(matches) : e.stories.slice(1);
  const sorted = forYou(rest, app.follows, play.read || {});
  const picks = order === "foryou" ? sorted : rest.map((s) => sorted.find((x) => x.s === s)!);
  const regions = REGION_ORDER.filter((r) => e.stories.some((s) => pct(mix(s.articles).region[r] || 0, s.articles.length) >= 25));
  const open = (s: Story) => nav.push({ name: "story", sid: s.sid });
  const updated = e.live?.updated;
  const staleHours = updated ? (Date.now() - Date.parse(updated)) / 36e5 : 0;
  const newCount = pending ? pending.stories.filter((s) => !e.stories.some((x) => x.sid === s.sid)).length : 0;
  const showNew = () => { apply(); top.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  return (
    <div className="scroll">
      <div ref={top} className="ticker" aria-hidden="true"><span>{"Same news · different planet · ".repeat(4)}</span><span>{"Same news · different planet · ".repeat(4)}</span></div>
      {pending && (
        <div className="newpillwrap">
          <button type="button" className="newpill" onClick={showNew}>
            <Icon name="chev" size={16} />{newCount ? `${newCount} new ${newCount === 1 ? "story" : "stories"}` : "Stories updated"} · tap to see
          </button>
        </div>
      )}
      <header className="mast">
        <p className="brand">News <mark>Lens</mark></p>
        <div className="mast-right">
          <p className="label">{updated ? new Date(updated).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) : dayLabel(day, { weekday: "short", day: "numeric", month: "short" })}</p>
          {ready && !session && <button type="button" className="btn small primary" onClick={() => nav.push({ name: "signin", why: "signup" })}>Sign up</button>}
        </div>
      </header>
      {updated ? (staleHours > 8 && <p className="stale" role="status">These stories were last updated {ago(updated)}. They're usually regrouped every two hours.</p>)
        : age > 1 && <p className="stale" role="status">This is the latest edition, from {dayLabel(day, { day: "numeric", month: "long" })}. A new one usually lands at 6:30 AM Pacific.</p>}
      <p className="dek">One story, the whole world's press. {e.stories.length} stories from {outlets} {e.followed ? `of the ${e.followed.outlets} outlets we follow` : "outlets"}, in {nations} countries.</p>
      {updated && <p className="updline"><span className="livedot" aria-hidden="true" />Updated {ago(updated)} · new every two hours</p>}
      <Ed size={40}><p className="line1">{edGreeting(e.stories.length, played, streak)}</p></Ed>

      {lead && (
        <article className="lead" style={{ ["--acc" as string]: accent(0) }}>
          {pic(lead).length > 0 && <div className="art" aria-hidden="true">{pic(lead).map((x, i) => <span key={i}>{x}</span>)}</div>}
          <div className="lead-in">
            <p className="label">{updated ? "Top story right now" : "Today's top story"}{lead.topic ? ` · ${lead.topic}` : ""}</p>
            <h1>{lead.title}</h1>
            <p className="meta"><Fresh s={lead} read={!!play.read[lead.sid]} />{lead.articles.length} articles · {lead.outlets} outlets · {countries(lead).length} countries</p>
            {keyLine(lead) && <p className="split"><b>Where they split:</b> {inline(keyLine(lead), "lead")}</p>}
            <Coverage s={lead} />
            <button type="button" className="btn big" onClick={() => open(lead)}>See how the world told it <Icon name="chev" size={18} /></button>
          </div>
        </article>
      )}

      <GameCard />

      {e.stories.some(blindspot) && (
        <section className="block blind">
          <h2>Blindspots</h2>
          <p className="fine">Stories one part of the world's press barely touched. The same for everyone.</p>
          <ul className="minis">
            {e.stories.filter(blindspot).map((s) => (
              <li key={s.sid}><button type="button" className="slip mini" onClick={() => open(s)}><span className="bs">{blindspot(s)}</span><span className="hl">{s.title}</span></button></li>
            ))}
          </ul>
        </section>
      )}

      <CoverageKey />

      <section className="block">
        <div className="row-head"><h2>More stories</h2></div>
        {personal ? (
          <div className="seg" role="group" aria-label="Sort the stories">
            <button type="button" aria-pressed={order === "foryou"} onClick={() => setOrder("foryou")}>For you</button>
            <button type="button" aria-pressed={order === "top"} onClick={() => setOrder("top")}>Biggest first</button>
          </div>
        ) : (
          <button type="button" className="nudge row" onClick={() => nav.switchTab("following")}>
            <Icon name="following" size={20} /><span>Follow a few places or topics and this list sorts itself for you. Nothing is hidden; only the order changes.</span>
          </button>
        )}
        {order === "foryou" && personal && <p className="fine">Sorted by what you follow and read. Stories you've read go down unless they've changed.</p>}
        <label className="search"><Icon name="search" size={18} /><span className="sr">Search the stories</span>
          <input type="search" placeholder="Search stories, topics, outlets or countries" value={q} onChange={(ev) => setQ(ev.target.value)} /></label>
        <div className="chips" role="group" aria-label="Stories big in">
          {["", ...regions].map((r) => (
            <button key={r || "all"} type="button" className="chip" aria-pressed={region === r} onClick={() => setRegion(r)}>{r || "All"}</button>
          ))}
        </div>
        <div className="slips">
          {picks.length ? picks.map(({ s, why, change }) => (
            <StoryCard key={s.sid} s={s} i={e.stories.indexOf(s)} tag={(order === "foryou" ? why : storyMatches(s, app.follows)) || undefined} change={change} onOpen={() => open(s)} />
          )) : <p className="fine">No story matches.</p>}
        </div>
      </section>

      <footer className="about">
        <p>News Lens follows {e.followed ? `${e.followed.outlets} news outlets in ${e.followed.countries} countries (${e.followed.english} of them in English, the language the stories use)` : "about 136 news outlets around the world"}. An outlet shows up here only when it covered one of these stories: right now that's {outlets}.</p>
        <p>How it works: articles from these outlets are grouped into stories by the words they share{updated ? ", every two hours" : ""}. The top stories are the ones covered most widely and growing fastest right now. An AI model compares how the outlets covered each story, using only their headlines and summaries. Every quoted phrase is checked against the article it cites, and every outlet named is checked too; anything flagged is rewritten or held back.{updated ? " A comparison is written again once a story has 30% new articles; until then, new articles are added to the end of its list." : ""}</p>
        <p>"For you" only changes the order of the stories, using what you follow and what you've opened on this phone. The top story and the blindspots are the same for everyone.</p>
        <p>The game picks headlines containing a phrase the comparison quoted, from three countries, copied exactly from each outlet's news feed. It changes once a day, at 6:30 AM Pacific, so everyone plays the same five. Stories about deaths are never turned into rounds.</p>
        <p>Ed is a made-up character. His reactions are stock lines. His one remark per round about the headlines was written by an AI model, and every phrase he quotes is checked against the headlines shown. He teases the wording and the player, never the people in the news.</p>
        <p>Ownership and lean labels are early and may change. Headlines belong to their publishers; tap one to read the original. RT and TASS are Russian state media under sanctions in the EU and Canada. Their headlines are quoted here for comparison, labelled, and never linked.</p>
        <p>{updated ? `Stories last updated ${new Date(updated).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}.` : `Stories grouped and written ${e.exported.replace("T", " at ")}, Pacific time.`}</p>
      </footer>
    </div>
  );
}
