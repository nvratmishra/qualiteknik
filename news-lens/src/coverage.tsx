import { useState } from "react";
import { canon, cname, countries, mix, pct } from "./lib";
import type { Story } from "./types";
import { Flag, useEdition } from "./ui";

/* What a story's coverage looks like, drawn so it can be read without a manual:
   a map (where the articles came from, and which countries the story is about), who owns the news sources,
   which way they lean (where that is agreed), and how Western the coverage is. Every colour has a label. */

export const OWN = [
  { k: "state", name: "State-run", color: "var(--o-state)", about: "run or funded and controlled by a government" },
  { k: "public", name: "Public broadcaster", color: "var(--o-public)", about: "publicly funded, with editorial independence (BBC, CBC)" },
  { k: "private", name: "Private", color: "var(--o-private)", about: "owned by a company, family or person" },
  { k: "nonprofit", name: "Nonprofit", color: "var(--o-nonprofit)", about: "owned by a trust or nonprofit" },
];
export const SIDE = [
  { k: "left", name: "Left", color: "var(--l-left)" },
  { k: "centre", name: "Centre", color: "var(--l-centre)" },
  { k: "right", name: "Right", color: "var(--l-right)" },
];
const WEST_NOTE = "North America, UK & Ireland, Western Europe, Australia & New Zealand";

/** Why a story is a blind spot, with the numbers behind it. */
export function blindspotWhy(s: Story): { label: string; why: string } | null {
  const m = mix(s.articles), n = m.n;
  if (n < 6) return null;
  if (m.west / n < 0.2) return { label: "Barely covered in the West", why: `${m.west} of ${n} articles came from Western news sources.` };
  if (m.west / n > 0.8) return { label: "Barely covered outside the West", why: `${n - m.west} of ${n} articles came from outside the West.` };
  if ((m.own.state || 0) / n > 0.55) return { label: "Mostly state media", why: `${m.own.state} of ${n} articles came from state-run news sources.` };
  if (m.rated >= 8 && m.side.left / m.rated < 0.15) return { label: "Left-leaning news sources barely covered it", why: `${m.side.left} of the ${m.rated} articles from news sources with a left/right label lean left.` };
  if (m.rated >= 8 && m.side.right / m.rated < 0.15) return { label: "Right-leaning news sources barely covered it", why: `${m.side.right} of the ${m.rated} articles from news sources with a left/right label lean right.` };
  return null;
}

function Stacked({ parts, label }: { parts: { name: string; color: string; n: number }[]; label: string }) {
  const shown = parts.filter((p) => p.n > 0), total = shown.reduce((t, p) => t + p.n, 0);
  return (
    <>
      <div className="sbar" role="img" aria-label={`${label}: ` + shown.map((p) => `${p.name} ${p.n}`).join(", ")}>
        {shown.map((p) => (
          <span key={p.name} style={{ flex: p.n, background: p.color }}>
            {pct(p.n, total) >= 18 && <b>{pct(p.n, total)}%</b>}
          </span>))}
      </div>
      <p className="key">{shown.map((p) => <span key={p.name}><i style={{ background: p.color }} />{p.name} <b>{p.n}</b></span>)}</p>
    </>
  );
}

/** The map: red circles where the articles came from (bigger, more articles); a dashed ring on each country the story is about. */
export function CoverageMap({ s, label = true }: { s: Story; label?: boolean }) {
  const e = useEdition();
  const cs = countries(s).filter(([k]) => e.places[k]);
  const involved = [...new Set(s.involved.map(canon))].filter((k) => e.places[k]);
  const size: Record<string, number> = {};
  cs.forEach(([k, n]) => { size[k] = Math.max(2.4, 2.3 * Math.sqrt(n)); });
  const a11y = label
    ? { role: "img", "aria-label": `Articles by country: ${cs.map(([k, n]) => `${cname(k)} ${n}`).join(", ")}${involved.length ? `. The story is about ${involved.map(cname).join(", ")}.` : ""}` }
    : { "aria-hidden": true };
  return (
    <svg className="map mini" viewBox="0 0 280 113" {...a11y}>
      <use href="#land" />
      {cs.map(([k, n]) => {
        const [lon, lat] = e.places[k];
        return <circle key={k} className={`cov${/in exile/.test(k) ? " exile" : ""}`} cx={lon + 130} cy={75 - lat} r={size[k].toFixed(1)}><title>{`${cname(k)}: ${n}`}</title></circle>;
      })}
      {involved.map((k) => {
        const [lon, lat] = e.places[k];
        return <circle key={"i" + k} className="stake" cx={lon + 130} cy={75 - lat} r={((size[k] || 2) + 2.6).toFixed(1)}><title>{`${cname(k)}: in the story`}</title></circle>;
      })}
    </svg>
  );
}

/** The full picture of who covered a story, for the story cards on the front page. */
export function Coverage({ s }: { s: Story }) {
  const m = mix(s.articles), n = m.n;
  const cs = countries(s), top = cs.slice(0, 4);
  const bs = blindspotWhy(s);
  return (
    <div className="coverage">
      <CoverageMap s={s} />
      <p className="maplegend">
        <span><i className="dot" />Where the articles came from (bigger, more)</span>
        {s.involved.length > 0 && <span><i className="ring" />A country the story is about</span>}
      </p>
      <p className="topc">
        <span className="lab">Most from</span>
        {top.map(([k, c]) => <span key={k} className="tc"><Flag c={k} />{cname(k)} <b>{c}</b></span>)}
        {cs.length > top.length && <span className="more">+{cs.length - top.length} more {cs.length - top.length === 1 ? "country" : "countries"}</span>}
      </p>
      <div className="covrow">
        <p className="lab">Who owns the news sources</p>
        <Stacked label="Who owns the news sources" parts={OWN.map((o) => ({ name: o.name, color: o.color, n: m.own[o.k] || 0 }))} />
      </div>
      <div className="covrow">
        <p className="lab">Left or right <span>· {m.rated} of {n} articles have a label</span></p>
        {m.rated >= 3
          ? <Stacked label="Left or right" parts={SIDE.map((x) => ({ name: x.name, color: x.color, n: m.side[x.k] || 0 }))} />
          : <p className="fine">Too few of these news sources have an agreed left/right label to say.</p>}
      </div>
      <p className="westline"><b>{pct(m.west, n)}%</b> from Western news sources <span>({WEST_NOTE})</span></p>
      {bs && <p className="bswhy"><span className="bs">Blindspot</span> <b>{bs.label}.</b> {bs.why}</p>}
    </div>
  );
}

const KEY_OPEN = "newslens-app-key-open";

/** The colour key for the story cards: closed until opened (the introduction explains the cards), then it remembers. */
export function CoverageKey() {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(KEY_OPEN) === "1"; } catch { return false; } });
  const toggle = (ev: React.SyntheticEvent<HTMLDetailsElement>) => {
    const o = (ev.currentTarget as HTMLDetailsElement).open;
    setOpen(o);
    try { localStorage.setItem(KEY_OPEN, o ? "1" : "0"); } catch { /* fine */ }
  };
  return (
    <details className="covkey" open={open} onToggle={toggle}>
      <summary>How to read the story cards</summary>
      <div className="keybody">
        <div className="keymap" aria-hidden="true">
          <svg viewBox="0 0 120 40" width="120" height="40"><rect x="0" y="0" width="120" height="40" rx="6" fill="var(--sea)" />
            <circle className="cov" cx="22" cy="20" r="5" /><circle className="cov" cx="44" cy="20" r="9" />
            <circle className="cov" cx="84" cy="20" r="5" /><circle className="stake" cx="84" cy="20" r="8.5" /></svg>
        </div>
        <p><b>Map.</b> A red circle shows where articles came from; the bigger it is, the more articles from that country. A dashed ring marks a country the story is about.</p>
        <p className="lab">Who owns the news sources</p>
        <ul className="keylist">{OWN.map((o) => <li key={o.k}><i style={{ background: o.color }} /><span><b>{o.name}</b>: {o.about}</span></li>)}</ul>
        <p className="lab">Left or right</p>
        <ul className="keylist">{SIDE.map((x) => <li key={x.k}><i style={{ background: x.color }} /><span><b>{x.name}</b></span></li>)}</ul>
        <p className="fine">Given only where media-rating sites broadly agree, so most news sources outside the US and UK have no label.</p>
        <p><b>Western news sources</b> are those based in {WEST_NOTE}. <span className="bs">Blindspot</span> marks a story one part of the press barely covered.</p>
      </div>
    </details>
  );
}
