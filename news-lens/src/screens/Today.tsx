import { useEffect, useMemo, useRef, useState } from "react";
import { ago, ageInDays, accent, changeLine, countries, dayLabel, forYou, isDone, isNew, isUpdated, keyLine, mainCountry, NEWS_LIMIT, pic, storyMatches, topicVar, total, type Change } from "../lib";
import { gameFor, localStreak, READ_GOAL, reading, setOrder, useLocal } from "../store";
import { useAccount } from "../supa";
import { useNav } from "../nav";
import type { Story } from "../types";
import { Genre, Globe, Icon, RankBadge, useEdition, useGame, useInline, useUpdates } from "../ui";
import { Coverage, CoverageKey } from "../coverage";
import { FeedCard, planFeed, ReadDots } from "../feed";
import { CardPhoto, PhotoFigure } from "../photo";

const EMPTY: Story = { id: "", sid: "", title: "", body: "", articles: [], involved: [], regions: [], outlets: 0 };
// Opened straight onto a story or a sign-in link: don't put the introduction in the way.
const OPENED_ON = typeof location !== "undefined" ? location.hash.replace(/^#\/?/, "") : "";

/** "New" for stories first seen in the last 6 hours, else "Updated 40 min ago" when articles joined in the last 3. */
function Fresh({ s, read }: { s: Story; read: boolean }) {
  if (isNew(s) && !read) return <span className="fresh new">New</span>;
  if (isUpdated(s) && s.updated_at) return <span className="fresh">Updated {ago(s.updated_at)}</span>;
  return null;
}

const rankOf = (e: { stories: Story[] }, s: Story) => s.rank || e.stories.indexOf(s) + 1;

export function StoryCard({ s, n, onOpen, tag, change }: { s: Story; n: number; onOpen: () => void; tag?: string; change?: Change | null }) {
  const { play } = useLocal();
  const p = pic(s);
  const read = !!play.read[s.sid];
  const [photoOk, setPhotoOk] = useState(true);
  const photo = s.photo && photoOk ? s.photo : null;
  return (
    <button type="button" className="slip ranked" onClick={onOpen} data-tip="See how the world told it: who covered it, from where, and where they split"
      style={{ ["--g" as string]: topicVar(s.topic) }}>
      {photo && <CardPhoto p={photo} onGone={() => setPhotoOk(false)} />}
      <span className="slip-top">
        <RankBadge n={n} c={mainCountry(s)} />
        <span className="slip-head">
          <span className="slip-tags"><Genre t={s.topic} />{tag && <span className="tag-follow">{tag}</span>}<Fresh s={s} read={read} /></span>
          <span className="hl">{s.title}</span>
        </span>
        {!photo && p.length > 0 && <span className="pic" aria-hidden="true">{p.slice(0, 2).join("")}</span>}
      </span>
      <span className="meta">
        {s.articles.length} articles · {s.outlets} news sources · {countries(s).length} countries
        {read && !change && <> · <span className="tick">read</span></>}
      </span>
      {change && <span className="changed"><b>Since you looked:</b> {changeLine(change)}</span>}
      <Coverage s={s} />
    </button>
  );
}

/** Today's game, always in reach: a bar pinned to the bottom of the front page, outside the news. After the first
 *  scroll it shrinks into a spinning globe in the corner, and grows back at the top of the page. */
export function GameBar({ mini = false }: { mini?: boolean }) {
  const e = useGame();
  const nav = useNav();
  const { stats } = useAccount();
  useLocal();
  const g = gameFor(e), R = e.rounds.length;
  if (!R) return null;
  const n = g.picks.filter((p) => p !== null).length, fin = isDone(g, e.rounds);
  const streak = stats ? stats.streak : localStreak(e.run);
  const go = () => nav.push(fin ? { name: "result" } : { name: "round" });
  return (
    <div className={`gamebar${mini ? " mini" : ""}`}>
      <button type="button" className="gamebar-in" onClick={go}
        aria-label={mini ? `Spin the Globe: ${fin ? "see today's score" : n ? `round ${n + 1} of ${R}` : "play today's game"}` : undefined}
        data-tip={fin ? "See today's score and your press pass" : "Today's game: guess which country's press wrote each headline"}>
        <Globe />
        <span className="gb-text" aria-hidden={mini || undefined}>
          <b>Spin the Globe</b>
          <small>{fin ? `Done today · ${total(g, e.rounds)} points` : n ? `Round ${n + 1} of ${R} is waiting` : `Today's ${R} headlines · 2 minutes`}{streak > 1 ? ` · ${streak} in a row` : ""}</small>
        </span>
        <span className="gb-go" aria-hidden={mini || undefined}>{fin ? "My pass" : n ? "Carry on" : "Play"}</span>
        <span className="gb-badge" aria-hidden="true">{fin ? "✓" : n ? `${n}/${R}` : "Play"}</span>
      </button>
    </div>
  );
}

export default function Today() {
  const all = useEdition();
  const e = { ...all, stories: all.stories.slice(0, NEWS_LIMIT) };   // the front page: the top 10
  const nav = useNav();
  const { app, play } = useLocal();
  const { session, ready } = useAccount();
  const { pending, apply, more, moreDone, wantMore } = useUpdates();
  const top = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const [mini, setMini] = useState(false);
  const [limit, setLimit] = useState(10);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const day = e.run.slice(0, 10), age = ageInDays(day);
  const outlets = new Set(e.stories.flatMap((s) => s.articles.map((a) => a.outlet))).size;
  const nations = new Set(e.stories.flatMap((s) => s.articles.map((a) => a.country))).size;
  const personal = app.follows.length > 0 || Object.keys(play.read || {}).length >= 3;
  const order = personal ? app.order : "top";

  // First visit: the introduction, once.
  useEffect(() => {
    if (!app.seenWelcome && (!OPENED_ON || OPENED_ON === "/")) nav.push({ name: "intro" });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Everything ranked after the top 10: the rest of this update, then more.json (loaded when the reader gets there).
  const tailAll = [...all.stories.slice(NEWS_LIMIT), ...(more || []).filter((m) => !all.stories.some((s) => s.sid === m.sid))];
  const known = [...e.stories, ...tailAll];
  // Categories: the ones in the ranked stories, biggest first.
  const counts = known.reduce<Record<string, number>>((m, s) => { if (s.topic) m[s.topic] = (m[s.topic] || 0) + 1; return m; }, {});
  const cats = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([t]) => t);
  const inCat = cat ? e.stories.filter((s) => s.topic === cat) : e.stories;
  const matches = (s: Story) => {
    if (!q) return true;
    const hay = (s.title + " " + (s.topic || "") + " " + s.articles.map((a) => `${a.outlet} ${a.country} ${a.title || a.quote || ""}`).join(" ")).toLowerCase();
    return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
  };
  const shown = inCat.filter(matches);
  // The lead is the top story (of the chosen category) and the same for everyone; only the rest is sorted for the reader.
  const lead = q ? undefined : shown[0];
  const rest = lead ? shown.slice(1) : shown;
  const sorted = forYou(rest, app.follows, play.read || {});
  const picks = order === "foryou" ? sorted : rest.map((s) => sorted.find((x) => x.s === s)!);
  const inline = useInline(lead || EMPTY);
  const open = (s: Story) => nav.push({ name: "story", sid: s.sid });
  const updated = e.live?.updated;
  const staleHours = updated ? (Date.now() - Date.parse(updated)) / 36e5 : 0;
  const newCount = pending ? pending.stories.filter((s) => !e.stories.some((x) => x.sid === s.sid)).length : 0;
  const showNew = () => { apply(); top.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const tail = tailAll.filter((s) => (!cat || s.topic === cat) && matches(s));
  const tailShown = tail.slice(0, limit);
  // Cards mixed into the list, one after every 10 stories. Planned once per list, so nothing moves while scrolling.
  const topShown = lead ? [lead, ...rest] : rest;
  const planKey = [cat, q, ...topShown.map((s) => s.sid), "|", ...tail.map((s) => s.sid)].join(",");
  const slots = useMemo(() => (q ? [] : planFeed(topShown, tail, app.follows, all.flags)), [planKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [dropped, setDropped] = useState<Record<number, true>>({});
  const nextUp = [...topShown, ...tail].filter((s) => !play.read[s.sid]).sort((a, b) => (a.rank || 999) - (b.rank || 999))[0];
  const slotAt = (k: number) => (slots[k] && !dropped[k]
    ? <FeedCard key={`slot${k}`} slot={slots[k]} next={nextUp} open={open} dismiss={() => setDropped((d) => ({ ...d, [k]: true }))} />
    : null);
  const rd = reading();
  const atEnd = moreDone && limit >= tail.length;
  const moreFailed = moreDone && !more; // offline, or the file couldn't be read: say so rather than "that's everything"
  const game = useGame(), gameFin = game.rounds.length > 0 && isDone(gameFor(game), game.rounds);
  const bumped = useRef(-1);
  useEffect(() => { setLimit(10); bumped.current = -1; }, [cat, q]);
  // The endless list: when the bottom comes near, fetch more.json (once), or show ten more. Checked on scroll, and
  // again after each batch renders (in case the reader is still near the bottom).
  const maybeMore = (el: HTMLElement | null) => {
    const s = sentinel.current;
    if (!el || !s || atEnd) return;
    if (s.getBoundingClientRect().top - el.getBoundingClientRect().top > el.clientHeight + 900) return;
    if (!moreDone) wantMore();
    if (limit < tail.length && bumped.current !== limit) { bumped.current = limit; setLimit(limit + 10); }
  };
  useEffect(() => { maybeMore(scroller.current); }, [limit, tail.length, moreDone]); // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = (ev: React.UIEvent<HTMLDivElement>) => {
    const el = ev.currentTarget, y = el.scrollTop;
    // The first scroll: the game bar shrinks to its globe, and the rest of the ranking starts loading.
    if (y > 40) { setMini(true); if (!moreDone) wantMore(); } else if (y < 8) setMini(false);
    maybeMore(el);
  };

  return (
    <div className="scroll today" ref={scroller} onScroll={onScroll}>
      <div ref={top} className="ticker" aria-hidden="true"><span>{"Same news · different planet · ".repeat(4)}</span><span>{"Same news · different planet · ".repeat(4)}</span></div>
      {pending && (
        <div className="newpillwrap">
          <button type="button" className="newpill" onClick={showNew} data-tip="Show the newest stories">
            <Icon name="chev" size={16} />{newCount ? `${newCount} new ${newCount === 1 ? "story" : "stories"}` : "Stories updated"} · tap to see
          </button>
        </div>
      )}
      <header className="mast">
        <p className="brand">News <mark>Lens</mark></p>
        <div className="mast-right">
          <button type="button" className="iconbtn small" aria-label="What is News Lens?" data-tip="What is News Lens?" onClick={() => nav.push({ name: "intro" })}><Icon name="info" size={20} /></button>
          {ready && !session && <button type="button" className="btn small primary" data-tip="Make a free account, or sign in: one email, no password" onClick={() => nav.push({ name: "signin", why: "signup" })}>Sign up</button>}
        </div>
      </header>
      {updated ? (staleHours > 8 && <p className="stale" role="status">These stories were last updated {ago(updated)}. They're usually regrouped every two hours.</p>)
        : age > 1 && <p className="stale" role="status">This is the latest edition, from {dayLabel(day, { day: "numeric", month: "long" })}. A new one usually lands at 6:30 AM Pacific.</p>}
      <p className="dek">The world's press on today's top {e.stories.length} stories, from {outlets} {e.followed ? `of the ${e.followed.outlets} news sources we follow` : "news sources"} in {nations} countries.</p>
      <p className="updline">
        {updated && <span className="livedot" aria-hidden="true" />}
        {(updated ? new Date(updated) : new Date(day + "T12:00:00")).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}
        {updated && <> · updated {ago(updated)} · new every two hours</>}
      </p>
      <button type="button" className="readline" onClick={() => nav.switchTab("me")} data-tip="Your reading streak: open 3 different stories a day">
        <ReadDots n={Math.min(rd.today, READ_GOAL)} />
        <span>{rd.done
          ? <><b>{rd.today} read today</b> · {rd.streak}-day reading streak</>
          : rd.streak
            ? <><b>{rd.today} of {READ_GOAL} today</b> · keep your {rd.streak}-day reading streak</>
            : <><b>{rd.today} of {READ_GOAL} today</b> · read {READ_GOAL} a day for a reading streak</>}</span>
      </button>

      {cats.length > 1 && (
        <div className="cats" role="group" aria-label="Show stories about">
          <button type="button" className="cat" aria-pressed={!cat} onClick={() => setCat("")} data-tip="Show every story">All <small>{known.length}</small></button>
          {cats.map((t) => {
            const k = counts[t];
            return <button key={t} type="button" className="cat" aria-pressed={cat === t} style={{ ["--g" as string]: topicVar(t) }}
              onClick={() => setCat(cat === t ? "" : t)} data-tip={`Show only ${t} stories`}><i aria-hidden="true" />{t} <small>{k}</small></button>;
          })}
        </div>
      )}

      {lead && (
        <article className="lead" style={{ ["--acc" as string]: accent(0), ["--g" as string]: topicVar(lead.topic) }}>
          {lead.photo ? <PhotoFigure p={lead.photo} className="lead-photo" />
            : pic(lead).length > 0 && <div className="art" aria-hidden="true">{pic(lead).map((x, i) => <span key={i}>{x}</span>)}</div>}
          <div className="lead-in">
            <div className="lead-top">
              <RankBadge n={rankOf(e, lead)} c={mainCountry(lead)} big />
              <p className="label">{cat ? `Top ${cat} story` : updated ? "Top story right now" : "Today's top story"}</p>
              <Genre t={lead.topic} big />
            </div>
            <h1><button type="button" className="hl-link" onClick={() => open(lead)} data-tip="See how the world told it: who covered it, from where, and where they split">
              {lead.title}<span className="arrow" aria-hidden="true"> →</span></button></h1>
            <p className="meta"><Fresh s={lead} read={!!play.read[lead.sid]} />{lead.articles.length} articles · {lead.outlets} news sources · {countries(lead).length} countries</p>
            {keyLine(lead) && <p className="split"><b>Where they split:</b> {inline(keyLine(lead), "lead")}</p>}
            <Coverage s={lead} />
          </div>
        </article>
      )}

      <section className="block">
        <div className="row-head"><h2>{cat ? `More ${cat}` : "More top stories"}</h2></div>
        {personal ? (
          <div className="seg" role="group" aria-label="Sort the stories">
            <button type="button" aria-pressed={order === "foryou"} onClick={() => setOrder("foryou")} data-tip="What you follow and read first">For you</button>
            <button type="button" aria-pressed={order === "top"} onClick={() => setOrder("top")} data-tip="In rank order, the same for everyone">By rank</button>
          </div>
        ) : (
          <button type="button" className="nudge row" onClick={() => nav.switchTab("following")} data-tip="Pick places and topics to follow">
            <Icon name="following" size={20} /><span>Follow a few places or topics and this list sorts itself for you. Nothing is hidden; only the order changes.</span>
          </button>
        )}
        <label className="search"><Icon name="search" size={18} /><span className="sr">Search the stories</span>
          <input type="search" placeholder="Search stories, news sources or countries" value={q} onChange={(ev) => setQ(ev.target.value)} /></label>
        <CoverageKey />
        <div className="slips">
          {picks.length ? picks.map(({ s, why, change }) => (
            <StoryCard key={s.sid} s={s} n={rankOf(e, s)} tag={(order === "foryou" ? why : storyMatches(s, app.follows)) || undefined} change={change} onOpen={() => open(s)} />
          )) : <p className="fine">{lead ? (cat ? `No other ${cat} story in the top 10. More below.` : "That's the only one.") : cat ? `No ${cat} story in the top 10. Keep going below.` : "No story in the top 10 matches."}</p>}
        </div>
        {slotAt(0)}
      </section>

      <section className="block keepgoing">
        <div className="row-head"><h2>Keep going</h2><p className="label">{tail.length ? `Ranked 11 to ${Math.max(...tail.map((s) => s.rank || 0), 11)}` : ""}</p></div>
        <p className="fine">Every other story the world's press is covering right now, still in rank order. Past number 14 there's no written comparison yet, but you can still see who covered each one, from where, and how.</p>
        <div className="slips">
          {tailShown.map((s, i) => [
            <StoryCard key={s.sid} s={s} n={s.rank || 0} tag={storyMatches(s, app.follows) || undefined} onOpen={() => open(s)} />,
            (i + 1) % 10 === 0 && i + 1 < tail.length ? slotAt((i + 1) / 10) : null,
          ])}
        </div>
        <div ref={sentinel} className="sentinel" aria-hidden="true" />
        {!atEnd && <p className="fine loadingmore">{more || moreDone ? "Loading more stories…" : "Scroll for more stories…"}</p>}
        {atEnd && moreFailed && (
          <p className="fine loadingmore">Couldn't load the rest of the ranking. <button type="button" className="linkish" onClick={wantMore}>Try again</button></p>
        )}
        {atEnd && !moreFailed && (
          <section className="card endcard">
            <p className="label">That's every story we're tracking right now</p>
            <h2>{cat ? `All ${tail.length + (lead ? 1 : 0) + rest.length} ${cat} stories, seen.` : `All ${known.length} stories, ranked and seen.`}</h2>
            <p>New stories arrive every two hours{updated ? `; this update came in ${ago(updated)}` : ""}. Meanwhile:</p>
            <div className="endgrid">
              {gameFin
                ? <button type="button" className="btn primary" onClick={() => nav.push({ name: "result" })} data-tip="Your score and press pass for today">Today's score</button>
                : <button type="button" className="btn primary" onClick={() => nav.push({ name: "round" })} data-tip="Today's five rounds">Spin the Globe</button>}
              <button type="button" className="btn" onClick={() => nav.switchTab("following")} data-tip="Pick places and topics to follow">Follow topics</button>
              {cat && <button type="button" className="btn" onClick={() => setCat("")}>All topics</button>}
              <button type="button" className="btn" onClick={() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" })} data-tip="Back to the top story">Back to the top</button>
            </div>
          </section>
        )}
      </section>

      <footer className="about">
        <p><button type="button" className="linkish" onClick={() => nav.push({ name: "intro" })} data-tip="A short introduction">What is News Lens?</button></p>
        <p>News Lens follows {e.followed ? `${e.followed.outlets} news sources in ${e.followed.countries} countries (${e.followed.english} of them in English, the language the stories use)` : "about 136 news sources around the world"}. A news source shows up here only when it covered one of these stories: right now that's {outlets}.</p>
        <p>How it works: articles from these news sources are grouped into stories by the words they share{updated ? ", every two hours" : ""}. The top {e.stories.length} are the stories covered most widely and growing fastest right now, numbered in that order. Each one's colour is its topic, and the flag behind its number is the country it is most about. An AI model compares how the news sources covered each story, using only their headlines and summaries. Every quoted phrase is checked against the article it cites, and every news source named is checked too; anything flagged is rewritten or held back.{updated ? " A comparison is written again once a story has 30% new articles; until then, new articles are added to the end of its list." : ""}</p>
        <p>"For you" only changes the order of the stories after the top one, using what you follow and what you've opened on this device. The numbers stay the same for everyone.</p>
        <p>The game picks headlines containing a phrase the comparison quoted, from three countries, copied exactly from each source's own news feed. It changes once a day, at 6:30 AM Pacific, so everyone plays the same five. Stories about deaths are never turned into rounds.</p>
        <p>Ed is a made-up character. His reactions are stock lines. His one remark per round about the headlines was written by an AI model, and every phrase he quotes is checked against the headlines shown. He teases the wording and the player, never the people in the news.</p>
        <p>Ownership and lean labels are early and may change. Headlines belong to their publishers; tap one to read the original. RT and TASS are Russian state media under sanctions in the EU and Canada. A few news sources are run by groups that Canada or the US list as terrorist organisations or sanction, like the Houthi-run Saba agency in Yemen and the Taliban-run Bakhtar agency in Afghanistan. These headlines are quoted for comparison, labelled with who runs them, and never linked. Headlines in other languages are machine-translated into English so they can be compared, with the original quoted under each one. Headlines from those groups that claim or cheer on an attack are left out, and they never appear in the game or share pictures. Flags are from flag-icons (MIT licence); country names and positions from world-countries (ODbL).</p>
        <p>{updated ? `Stories last updated ${new Date(updated).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}.` : `Stories grouped and written ${e.exported.replace("T", " at ")}, Pacific time.`}</p>
      </footer>
      <GameBar mini={mini} />
    </div>
  );
}
