import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ago, blindspot, canon, cname, countries, groupsFor, keyLine, kind, LENSES, mainCountry, regionColor, SECTION, topicFollow, whatChanged, when } from "../lib";
import { getApp, getPlay, noteDailyRead, reading, rememberRead, toggleFollow, useLocal } from "../store";
import { savePush, saveRead } from "../supa";
import type { Story } from "../types";
import { Flag, Genre, Icon, RankBadge, SourceLine, TopBar, useEdition, useGame, useInline, useSheet, useUpdates } from "../ui";
import { CoverageMap } from "../coverage";
import { ReadDots } from "../feed";
import { ShareSheet } from "../share";
import { PhotoFigure } from "../photo";

function Timeline({ s }: { s: Story }) {
  const dated = s.articles.map((a) => ({ a, t: Date.parse(a.published || "") })).filter((x) => !isNaN(x.t)).sort((x, y) => x.t - y.t);
  if (dated.length < 2) return null;
  const t0 = dated[0].t, t1 = dated[dated.length - 1].t, span = Math.max(1, t1 - t0), hrs = Math.round(span / 36e5);
  const first = dated[0].a;
  return (
    <section className="card timeline" aria-label="When it was reported">
      <p className="label">First reported</p>
      <p className="first"><Flag c={first.country} /><b>{first.outlet}</b>, {when(first.published)}</p>
      <p className="fine">{dated.length} articles over {hrs < 1 ? "less than an hour" : hrs + (hrs === 1 ? " hour" : " hours")}. Each dot is one article, coloured by where its news source is based.</p>
      <div className="dots" aria-hidden="true">
        {dated.map((x, i) => <i key={i} style={{ left: `${((100 * (x.t - t0)) / span).toFixed(1)}%`, background: regionColor(x.a.region) }} title={x.a.outlet} />)}
      </div>
      <p className="ends"><span>{when(dated[0].a.published)}</span><span>{when(dated[dated.length - 1].a.published)}</span></p>
    </section>
  );
}

function Analysis({ s }: { s: Story }) {
  const inline = useInline(s);
  const parts = useMemo(() => {
    const out: { title: string; check: boolean; nodes: ReactNode[] }[] = [];
    let part: (typeof out)[number] | null = null, list: ReactNode[] | null = null, n = 0;
    const flush = () => { if (list && part) { part.nodes.push(<ul key={`u${n++}`}>{list}</ul>); list = null; } };
    for (const rawLine of (s.body || "").split("\n")) {
      const l = rawLine.trim();
      if (l.startsWith("## ")) {
        flush();
        const check = /^## check/i.test(l), plain = l.slice(3).replace(/^\d+\.\s*/, "");
        part = { title: check ? "How this was checked" : SECTION[plain.toLowerCase()] || plain, check, nodes: [] };
        out.push(part);
        continue;
      }
      if (!part || !l || l.startsWith("Status:")) continue;
      if (l.startsWith("- ")) { (list = list || []).push(<li key={`l${n++}`}>{inline(l.slice(2), `a${n}`)}</li>); continue; }
      flush();
      if (part.check) part.nodes.push(<p key={`p${n++}`} className="checks">{l.replace(/^check_quotes\.py and check_outlets\.py:\s*/, "Automatic checks: ")}</p>);
      else if (/^(summaries are short|these summaries are short)/i.test(l)) part.nodes.push(<p key={`p${n++}`} className="aside">{inline(l, `a${n}`)}</p>);
      else part.nodes.push(<p key={`p${n++}`}>{inline(l, `a${n}`)}</p>);
    }
    flush();
    return out;
  }, [s, inline]);
  return <div className="analysis">{parts.map((p, i) => <section key={i} className={p.check ? "checked" : ""}><h3>{p.title}</h3>{p.nodes}</section>)}</div>;
}

/** What changed since the reader last opened this story (counted from what it looked like then). */
function Changed({ s, before }: { s: Story; before: ReturnType<typeof getPlay>["read"][string] | undefined }) {
  const inline = useInline(s);
  const c = whatChanged(s, before);
  if (!c) return null;
  const now = keyLine(s);
  return (
    <section className="card changedbox" aria-label="What changed since you last looked">
      <p className="label">Since you last looked, {ago(c.at)}</p>
      <ul>
        {c.more > 0 && <li><b>{c.more} more article{c.more === 1 ? "" : "s"}</b>{c.moreOut ? ` from ${c.moreOut} more news source${c.moreOut === 1 ? "" : "s"}` : ""}.</li>}
        {c.newCs.length > 0 && <li>Newly covering it: {c.newCs.map((k) => <span key={k} className="nobr"><Flag c={k} />{cname(k)} </span>)}</li>}
        {c.rewritten
          ? <li>The comparison was written again with the new coverage.{now && now !== c.key ? <> Where they split now: {inline(now, "chg")}</> : null}</li>
          : <li className="fine">The comparison below is the same; the new articles are at the end of the list.</li>}
      </ul>
    </section>
  );
}

export default function StoryScreen({ sid }: { sid: string }) {
  const e = useEdition();
  const game = useGame();
  const { app } = useLocal();
  // From the latest update when it's there; a game story that has since dropped off the list comes from the edition.
  const { more } = useUpdates();
  const s = e.stories.find((x) => x.sid === sid) || game.stories.find((x) => x.sid === sid) || (more || []).find((x) => x.sid === sid);
  const [lens, setLens] = useState("closeness");
  const [picked, setPicked] = useState<string | null>(null);
  const [before] = useState(() => getPlay().read[sid]);   // as it was before this visit
  const [hit, setHit] = useState<number | null>(null);     // this opening made today count for the reading streak
  const sheet = useSheet();

  useEffect(() => {
    if (!s) return;
    const rec = rememberRead(e, s);
    void saveRead(e.run, s.sid, rec);
    const r = noteDailyRead(s.sid);
    if (r.reached) {
      setHit(reading().streak);
      if (getApp().pushOn) void savePush().catch(() => undefined);   // so the morning alert knows
    }
  }, [e, s]);

  if (!s) return (
    <div className="scroll"><TopBar /><div className="pad"><h1 className="hl">That story isn't in this edition.</h1>
      <p className="fine">Stories are regrouped every two hours, and this one has dropped off the list. The latest are on the front page.</p></div></div>
  );

  const L = LENSES[lens], gs = groupsFor(s, L), groupOf: Record<number, (typeof gs)[number]> = {};
  gs.forEach((g) => g.n.forEach((n) => { groupOf[n] = g; }));
  const sel = picked !== null ? new Set((gs.find((g) => g.k === picked) || { n: [] as number[] }).n) : null;
  const outletsOf = (n: number[]) => [...new Set(n.map((i) => s.articles[i - 1].outlet))];
  const bs = blindspot(s);
  const followable: [string, string][] = [...new Set(s.involved.map(canon))].slice(0, 6).map((c) => [c, cname(c)]);
  if (s.topic) followable.push([topicFollow(s.topic), s.topic]);

  const share = () => sheet(<ShareSheet s={s} update={e.live?.update} />);

  return (
    <div className={`scroll story${sel ? " picking" : ""}`} data-picked={picked || undefined}>
      <TopBar title="The full picture" right={
        <button type="button" className="iconbtn" aria-label="Share this story" data-tip="Share this story: a picture and a link" onClick={share}><Icon name="share" /></button>} />
      <article className="pad">
        {hit !== null && (
          <p className="streakhit" role="status"><ReadDots n={3} /><span><b>3 stories today.</b> Your reading streak: {hit} {hit === 1 ? "day" : "days"}.</span></p>
        )}
        {s.photo && <PhotoFigure p={s.photo} className="page-photo" />}
        {(s.rank || s.topic) && <div className="story-tags">{s.rank && <RankBadge n={s.rank} c={mainCountry(s)} />}<Genre t={s.topic} big /></div>}
        <h1 className="hl">{s.title}</h1>
        <p className="meta">{s.articles.length} articles · {s.outlets} news sources · {countries(s).length} countries</p>
        {s.updated_at && <p className="meta">{s.first_seen ? `First seen ${ago(s.first_seen)}` : ""}{s.first_seen ? " · " : ""}last new article {ago(s.updated_at)}{s.written_at ? ` · comparison written ${ago(s.written_at)}` : ""}</p>}
        {followable.length > 0 && (
          <div className="chips follow-chips" role="group" aria-label="Follow the places and the topic of this story">
            {followable.map(([c, label]) => {
              const on = app.follows.includes(c);
              return <button key={c} type="button" className="chip" aria-pressed={on} onClick={() => toggleFollow(c)}
                data-tip={on ? `Stop following ${label}` : `Follow ${label}: its stories move up your front page, and big updates can send you an alert`}>
                <Flag c={c} />{on ? "Following " : "Follow "}{label}</button>;
            })}
          </div>
        )}
        <button type="button" className="btn small sharerow" onClick={share} data-tip="A picture of how the world told it, and a link that opens this story">
          <Icon name="share" size={17} /> Share how the world told it</button>
        <Changed s={s} before={before} />
        {s.body
          ? <SelCtxWrap sel={sel}><Analysis s={s} /></SelCtxWrap>
          : <section className="card nocomp">
              <p className="label">Ranked number {s.rank} right now</p>
              <p>This story isn't in the top 14, so its side-by-side comparison hasn't been written yet. If it climbs into the top 14, the comparison is written at the next update (every two hours).</p>
              <p className="fine">Below: every headline, who covered it, from where, and how each kind of news source told it.</p>
            </section>}

        <section className="card" aria-label="Who covered it">
          <p className="label">Where the {s.articles.length} articles came from</p>
          <CoverageMap s={s} />
          <p className="maplegend">
            <span><i className="dot" />Where the articles came from (bigger, more)</span>
            {s.involved.length > 0 && <span><i className="ring" />A country the story is about</span>}
          </p>
          <p className="places">{countries(s).map(([k, n]) => <span key={k}><Flag c={k} />{k}&nbsp;<b>{n}</b></span>)}</p>
          <div className="seg" role="group" aria-label="Sort the news sources by">
            {Object.entries(LENSES).map(([k, v]) => <button key={k} type="button" aria-pressed={k === lens} onClick={() => { setLens(k); setPicked(null); }}>{v.label}</button>)}
          </div>
          <p className="explain">{L.explain(s)}</p>
          <div className="bar" role="img" aria-label={gs.map((g) => `${g.name}: ${g.n.length}`).join(", ")}>
            {gs.map((g) => <span key={g.k} style={{ flex: g.n.length, background: g.color }} title={`${g.name}: ${g.n.length}`} />)}
          </div>
          <div className="groups">
            {gs.map((g) => (
              <button key={g.k} type="button" className="grp" aria-pressed={picked === g.k} onClick={() => setPicked(picked === g.k ? null : g.k)}>
                <span className="dot" style={{ background: g.color }} />
                <span><span className="name">{g.name} · {g.n.length} of {s.articles.length}</span><span className="who">{outletsOf(g.n).join(", ")}</span></span>
              </button>
            ))}
          </div>
          <p className="hint">Tap a group to mark what its news sources wrote in the comparison above.</p>
        </section>

        <Timeline s={s} />
        {bs && <p className="bsline"><span className="bs">Blindspot</span> {bs}.</p>}

        <section className="sources" aria-label="All the articles">
          <h3>All {s.articles.length} articles</h3>
          {s.articles.map((a, i) => {
            const g = groupOf[i + 1];
            return (
              <div key={i} className={`src${sel ? (sel.has(i + 1) ? "" : " dim") : ""}`}>
                <span className="who">{a.outlet}<span className="tag"><i style={{ background: g.color }} />{g.short}</span></span>
                <span className="meta"><Flag c={a.country} />{cname(a.country)} · {kind(a)}{a.published ? ` · ${when(a.published)}` : ""}</span>
                {a.parent && <span className="ownedby">Owned by {a.parent}</span>}
                <SourceLine a={a} />
              </div>);
          })}
        </section>
        <p className="fine end">Headlines belong to their publishers. Tap one to read the original. <Icon name="chev" size={14} /></p>
      </article>
    </div>
  );
}

/** Marks the citation pills written by the picked group. */
function SelCtxWrap({ sel, children }: { sel: Set<number> | null; children: ReactNode }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!el) return;
    el.querySelectorAll<HTMLButtonElement>(".cite").forEach((c) => {
      const on = !!sel && (c.dataset.ns || "").split(",").some((n) => sel.has(+n));
      c.classList.toggle("on", on);
    });
  });
  return <div ref={setEl}>{children}</div>;
}
