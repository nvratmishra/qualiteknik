import { createContext, Fragment, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import type { Article, Edition, Live, Round, Story } from "./types";
import { canon, cname, countries, kind, mix, pct, safeUrl, SANCTION_NOTE, SHORT, topicVar, langName } from "./lib";
import { useNav } from "./nav";

/* The edition everyone is reading (today's, or one from the archive) ------------------------------------ */

export const EditionCtx = createContext<Edition | null>(null);
/** The news: today's stories (from the latest two-hourly update when there is one), or an archived edition's. */
export const useEdition = () => useContext(EditionCtx) as Edition;
/** The game: the morning edition (its rounds, and the stories they come from), or an archived edition. */
export const GameCtx = createContext<Edition | null>(null);
export const useGame = () => (useContext(GameCtx) || useContext(EditionCtx)) as Edition;

/** A newer update that arrived while the reader was on the page (shown when they tap "New stories"), and the
 *  stories ranked after the top ones (more.json), loaded when the reader scrolls that far. */
export interface Updates { pending: Live | null; apply: () => void; more: Story[] | null; moreDone: boolean; wantMore: () => void }
export const UpdatesCtx = createContext<Updates>({ pending: null, apply: () => undefined, more: null, moreDone: false, wantMore: () => undefined });
export const useUpdates = () => useContext(UpdatesCtx);

/* Flags: small drawings sent with the data (emoji flags don't show on Windows) --------------------------- */

const fslug = (c: string) => "fl-" + c.toLowerCase().replace(/[^a-z]+/g, "-");
export function FlagStyles({ flags }: { flags: Record<string, string> }) {
  const css = useMemo(() => Object.entries(flags).map(([c, svg]) =>
    `.${fslug(c)}{background-image:url("data:image/svg+xml,${encodeURIComponent(svg)}")}`).join("\n"), [flags]);
  return <style>{css}</style>;
}
export function Flag({ c }: { c: string }) {
  const e = useContext(EditionCtx);
  if (!e || !e.flags[c]) return null;
  return <i className={`flag ${fslug(c)}`} aria-hidden="true" />;
}

/* Ed, the night editor ------------------------------------------------------------------------------------ */

const MOUTH: Record<string, string> = { ok: "M17 36q7 6 14-1", bad: "M18 38q6-4 12 0", "": "M18 37h12" };
export function EdFace({ mood = "", size = 44 }: { mood?: "" | "ok" | "bad"; size?: number }) {
  return (
    <svg className={`edface ${mood}`} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <circle className="skin" cx="24" cy="27" r="17" />
      <path className="visor" d="M6 22Q24 3 42 22l5 4Q24 15 1 26z" />
      <circle className="lens" cx="17" cy="28" r="4.6" /><circle className="lens" cx="31" cy="28" r="4.6" />
      <path className="line" d="M21.6 28h4.8" />
      <circle className="eye" cx="17" cy="28" r="1.4" /><circle className="eye" cx="31" cy="28" r="1.4" />
      <path className="line" d={MOUTH[mood]} />
    </svg>
  );
}
export function Ed({ children, mood = "", label = true, size = 44 }: { children: ReactNode; mood?: "" | "ok" | "bad"; label?: boolean; size?: number }) {
  return (
    <div className={`ed ${mood}`}>
      <EdFace mood={mood} size={size} />
      <div className="bubble">{label && <p className="label">Ed, night editor</p>}{children}</div>
    </div>
  );
}

/* The world map, the spinning globe and the game board -------------------------------------------------- */

export function LandDefs({ d }: { d: string }) {
  return <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false"><defs><path id="land" d={d} /></defs></svg>;
}

export function Globe({ size }: { size?: number }) {
  // Each globe needs its own ids: a clip path inside a hidden screen would not clip the visible one.
  const id = useId().replace(/:/g, "");
  return (
    <svg className="globe" viewBox="-8 -8 116 122" aria-hidden="true" style={size ? { width: size } : undefined}>
      <defs>
        <clipPath id={`gc${id}`}><circle cx="50" cy="50" r="46" /></clipPath>
        <radialGradient id={`gs${id}`} cx="34%" cy="30%" r="75%"><stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset=".45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#140a46" stopOpacity=".42" /></radialGradient>
      </defs>
      <ellipse className="cast" cx="56" cy="108" rx="30" ry="5" opacity=".28" />
      <line className="axis" x1="50" y1="-6" x2="50" y2="4" /><line className="axis" x1="50" y1="96" x2="50" y2="106" />
      <circle className="ocean" cx="50" cy="50" r="46" />
      <g clipPath={`url(#gc${id})`}><g className="lands">
        <use href="#land" transform="translate(0 14) scale(.5556)" /><use href="#land" transform="translate(200 14) scale(.5556)" /><use href="#land" transform="translate(-200 14) scale(.5556)" />
      </g></g>
      <circle className="shade" cx="50" cy="50" r="46" fill={`url(#gs${id})`} /><circle className="rim" cx="50" cy="50" r="46" />
    </svg>
  );
}

/** A story's rank, as a round badge filled with the flag of the country the story is most about. */
export function RankBadge({ n, c, big }: { n: number; c?: string | null; big?: boolean }) {
  const e = useContext(EditionCtx);
  const key = c && e ? [c, canon(c), cname(c)].find((k) => e.flags[k]) : undefined;
  return (
    <span className={`rank${key ? " flagged " + fslug(key) : ""}${big ? " big" : ""}`}
      data-tip={`Number ${n} right now${key ? `. The flag: ${cname(key)}, the country this story is most about` : ""}`}>
      <b>{n}</b>
    </span>
  );
}

/** The story's genre, in its own colour. */
export function Genre({ t, big }: { t?: string; big?: boolean }) {
  if (!t) return null;
  return <span className={`genre${big ? " big" : ""}`} style={{ ["--g" as string]: topicVar(t) }}>{t}</span>;
}

/* The spinning globe of Spin the Globe. The world map is a flat strip that slides behind a round window with
   light and shade on top; one full turn is 200 units (the 280-unit map scaled by .5556, plus the Pacific).
   Give it a target [lon, lat] and it spins two turns and settles with that place in the middle, then drops a pin. */
const TURN = 200, K = 0.5556, IDLE_MS = 16000;
const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export function SpinGlobe({ size = 170, target, label }: { size?: number; target?: [number, number] | null; label?: string }) {
  const id = useId().replace(/:/g, "");
  const born = useRef(performance.now());
  const [x, setX] = useState<number | null>(null);    // null: idle spin (CSS); a number: held at that offset
  const [moving, setMoving] = useState(false);
  const [pinned, setPinned] = useState(false);
  const lon = target ? target[0] : null, lat = target ? target[1] : null;
  useEffect(() => {
    if (lon === null) { setX(null); setPinned(false); return; }
    const centre = 50 - (lon + 130) * K;
    if (reducedMotion()) { setX(centre); setPinned(true); return; }
    // Start from where the idle spin is right now, so the turn begins without a jump.
    const now = -TURN * (((performance.now() - born.current) % IDLE_MS) / IDLE_MS);
    let to = centre;
    while (to > now - 2 * TURN) to -= TURN;
    setPinned(false); setMoving(false); setX(now);
    const a = requestAnimationFrame(() => requestAnimationFrame(() => { setMoving(true); setX(to); }));
    const b = window.setTimeout(() => { setMoving(false); setX(centre); setPinned(true); }, 1750);
    return () => { cancelAnimationFrame(a); clearTimeout(b); };
  }, [lon, lat]);
  const pinY = lat === null ? 50 : 14 + (75 - lat) * K;
  const style = x === null ? undefined : { transform: `translateX(${x}px)`, transition: moving ? "transform 1.7s cubic-bezier(.12,.72,.18,1)" : "none", animation: "none" };
  return (
    <svg className={`globe spinglobe${moving ? " moving" : ""}`} viewBox="-8 -8 116 122" style={{ width: size }} role={label ? "img" : undefined}
      aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <clipPath id={`sc${id}`}><circle cx="50" cy="50" r="46" /></clipPath>
        <radialGradient id={`ss${id}`} cx="34%" cy="30%" r="75%"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#140a46" stopOpacity=".46" /></radialGradient>
      </defs>
      <ellipse className="cast" cx="56" cy="108" rx="30" ry="5" opacity=".28" />
      <line className="axis" x1="50" y1="-6" x2="50" y2="4" /><line className="axis" x1="50" y1="96" x2="50" y2="106" />
      <circle className="ocean" cx="50" cy="50" r="46" />
      <g clipPath={`url(#sc${id})`}><g className="lands" style={style}>
        {[-1, 0, 1, 2, 3, 4].map((k) => <use key={k} href="#land" transform={`translate(${k * TURN} 14) scale(${K})`} />)}
      </g></g>
      <circle className="shade" cx="50" cy="50" r="46" fill={`url(#ss${id})`} /><circle className="rim" cx="50" cy="50" r="46" />
      {pinned && <g className="pin" transform={`translate(50 ${pinY.toFixed(1)})`}><g className="pin-in">
        <circle className="halo" r="5" /><path d="M0 0c-4-6-6-9-6-12a6 6 0 0 1 12 0c0 3-2 6-6 12z" /><circle className="dot" cy="-12" r="2.2" />
      </g></g>}
    </svg>
  );
}

/** Tooltips for every link and button that has one (data-tip), and for every outside link (where it goes).
 *  Only on screens with a mouse or trackpad; phones show nothing on hover. */
export function TipLayer() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; below: boolean } | null>(null);
  useEffect(() => {
    if (typeof matchMedia !== "function" || !matchMedia("(hover: hover)").matches) return;
    let cur: Element | null = null;
    const textFor = (el: Element): string => {
      const t = el.getAttribute("data-tip");
      if (t) return t;
      if (el instanceof HTMLAnchorElement && el.href) {
        try {
          const u = new URL(el.href);
          return u.origin === location.origin ? "" : `Opens ${u.hostname.replace(/^www\./, "")} in a new tab`;
        } catch { return ""; }
      }
      return "";
    };
    const over = (ev: Event) => {
      const el = ev.target instanceof Element ? ev.target.closest("[data-tip], a[href]") : null;
      if (el === cur) return;
      cur = el;
      const text = el ? textFor(el) : "";
      if (!el || !text) { setTip(null); return; }
      const r = el.getBoundingClientRect(), below = r.top < 70;
      setTip({ text, x: Math.min(innerWidth - 16, Math.max(16, r.left + r.width / 2)), y: below ? r.bottom + 8 : r.top - 8, below });
    };
    const hide = () => { cur = null; setTip(null); };
    document.addEventListener("pointerover", over, true);
    document.addEventListener("focusin", over, true);
    document.addEventListener("scroll", hide, true);
    document.addEventListener("pointerdown", hide, true);
    window.addEventListener("blur", hide);
    return () => {
      document.removeEventListener("pointerover", over, true);
      document.removeEventListener("focusin", over, true);
      document.removeEventListener("scroll", hide, true);
      document.removeEventListener("pointerdown", hide, true);
      window.removeEventListener("blur", hide);
    };
  }, []);
  if (!tip) return null;
  return <div className={`tip${tip.below ? " below" : ""}`} role="tooltip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>;
}

// The map runs 130 W to 150 E and 75 N to 38 S, one unit to a degree. Bigger circle, more articles; rings are outlets in exile.
export function Bubbles({ s }: { s: Story }) {
  const e = useEdition();
  return <>{countries(s).filter(([k]) => e.places[k]).map(([k, n]) => {
    const [lon, lat] = e.places[k], r = Math.max(2.4, 2.3 * Math.sqrt(n));
    return <circle key={k} className={`cov${/in exile/.test(k) ? " exile" : ""}`} cx={lon + 130} cy={75 - lat} r={r.toFixed(1)}><title>{`${k}: ${n}`}</title></circle>;
  })}</>;
}
export function WorldMap({ s, label }: { s: Story; label?: boolean }) {
  const a11y = label ? { role: "img", "aria-label": "Articles by country: " + countries(s).map(([k, n]) => `${k} ${n}`).join(", ") } : { "aria-hidden": true };
  return <svg className="map mini" viewBox="0 0 280 113" {...a11y}><use href="#land" /><Bubbles s={s} /></svg>;
}

function spots(places: Edition["places"], opts: Round["options"]) {
  const P = opts.map((o) => { const [lon, lat] = places[o.country] || [0, 0]; return { x: lon + 130, y: 75 - lat, tx: lon + 130, ty: 75 - lat }; });
  for (let k = 0; k < 14; k++) for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    let dx = P[j].x - P[i].x, dy = P[j].y - P[i].y;
    const d = Math.hypot(dx, dy) || 0.01;
    if (d < 16) { const m = (16 - d) / 2; dx /= d; dy /= d; P[i].x -= dx * m; P[i].y -= dy * m; P[j].x += dx * m; P[j].y += dy * m; }
  }
  P.forEach((p) => { p.x = Math.min(271, Math.max(9, p.x)); p.y = Math.min(104, Math.max(9, p.y)); });
  return P;
}
export function Board({ r, s, pick, onPick }: { r: Round; s?: Story; pick: number | null; onPick: (i: number) => void }) {
  const e = useEdition();
  const P = spots(e.places, r.options), shown = pick !== null;
  const label = "World map with three numbered pins: " + r.options.map((o, i) => `${i + 1} ${cname(o.country)}`).join(", ");
  return (
    <div className="boardbox">
      <svg className="map" viewBox="0 0 280 113" role="img" aria-label={label}>
        <use href="#land" />
        {shown && s && <Bubbles s={s} />}
        {P.map((p, i) => Math.hypot(p.x - p.tx, p.y - p.ty) > 1.5 && (
          <g key={"l" + i}><line className="leadline" x1={p.x.toFixed(1)} y1={p.y.toFixed(1)} x2={p.tx} y2={p.ty} /><circle className="true" cx={p.tx} cy={p.ty} r="1.4" /></g>))}
        {r.options.map((_o, i) => {
          const cls = !shown ? "idle" : i === r.answer ? "ok" : i === pick ? "bad" : "off";
          return (
            <g key={i} className={`pin ${cls}`} transform={`translate(${P[i].x.toFixed(1)} ${P[i].y.toFixed(1)})`} onClick={() => !shown && onPick(i)}>
              {!shown && <circle className="halo" r="6.6" />}
              <circle className="hit" r="12" /><circle className="dot" r="6.6" /><text y="2.7">{i + 1}</text>
            </g>);
        })}
      </svg>
    </div>
  );
}

/* Bars -------------------------------------------------------------------------------------------------- */

const NM: Record<string, string> = { state: "State-run", public: "Public broadcaster", private: "Private", nonprofit: "Nonprofit" };
export function OwnBar({ arts }: { arts: Article[] }) {
  const m = mix(arts), order = ["state", "public", "private", "nonprofit"].filter((k) => m.own[k]);
  return (
    <span className="ownbar">
      <span className="minibar" role="img" aria-label={order.map((k) => `${NM[k]} ${m.own[k]}`).join(", ")}>
        {order.map((k) => <i key={k} style={{ flex: m.own[k], background: `var(--o-${k})` }} />)}
      </span>
      <span className="minilab"><b>{pct(m.own.state || 0, m.n)}%</b> state-run · <b>{pct(m.west, m.n)}%</b> Western press</span>
    </span>
  );
}
export function Bar({ counts, colorOf, nameOf }: { counts: Record<string, number>; colorOf: (k: string) => string; nameOf: (k: string) => string }) {
  const keys = Object.keys(counts).filter((k) => counts[k]).sort((a, b) => counts[b] - counts[a]);
  const n = keys.reduce((t, k) => t + counts[k], 0);
  if (!n) return <p className="fine">Nothing yet.</p>;
  return (
    <>
      <div className="bar" role="img" aria-label={keys.map((k) => `${nameOf(k)} ${pct(counts[k], n)}%`).join(", ")}>
        {keys.map((k) => <span key={k} style={{ flex: counts[k], background: colorOf(k) }} />)}
      </div>
      <p className="legend">{keys.map((k) => <span key={k}><i style={{ background: colorOf(k) }} />{nameOf(k)} {pct(counts[k], n)}%</span>)}</p>
    </>
  );
}

/* The bottom sheet ("Who wrote that") --------------------------------------------------------------------- */

const SheetCtx = createContext<(content: ReactNode | null) => void>(() => undefined);
export const useSheet = () => useContext(SheetCtx);
export function SheetHost({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<ReactNode | null>(null);
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const show = (c: ReactNode | null) => {
    if (c) { setContent(c); requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true))); }
    else { setOpen(false); window.setTimeout(() => setContent(null), 320); }
  };
  useEffect(() => { if (open) closeRef.current?.focus(); }, [open]);
  useEffect(() => {
    const k = (ev: KeyboardEvent) => { if (ev.key === "Escape" && content) show(null); };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  });
  return (
    <SheetCtx.Provider value={show}>
      {children}
      {content && (
        <div className={`sheetback${open ? " open" : ""}`} onClick={(ev) => { if (ev.target === ev.currentTarget) show(null); }}>
          <div className="sheet" role="dialog" aria-modal="true">
            <div className="grab" aria-hidden="true" />
            {content}
            <button ref={closeRef} type="button" className="btn wide" onClick={() => show(null)}>Close</button>
          </div>
        </div>
      )}
    </SheetCtx.Provider>
  );
}

/* Analysis text: **bold**, [n] citations as pills naming who wrote it, and a flag before each country name --- */

const reEsc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function nums(group: string) {
  const out: number[] = [];
  for (const part of group.split(",")) {
    const p = part.trim(), r = p.match(/^(\d+)\s*-\s*(\d+)$/);
    if (r) { const a = +r[1], b = +r[2]; if (b >= a && b - a < 60) for (let n = a; n <= b; n++) out.push(n); }
    else if (/^\d+$/.test(p)) out.push(+p);
  }
  return out;
}

/** Under a translated headline: the language, and the outlet's own words quoted (owner's request, 28 Dec 2026). */
function Original({ a }: { a: Article }) {
  if (!a.original) return null;
  return (
    <span className="trans">Translated from {langName(a.lang)}. Original: <q lang={a.lang || undefined} dir="auto">{a.original}</q></span>
  );
}

export function SourceLine({ a }: { a: Article }) {
  const url = safeUrl(a.link);
  if (a.withheld && a.quote) return <span>{a.quote} <Original a={a} /><span className="withheld">{a.note || SANCTION_NOTE}</span></span>;
  if (a.withheld) return <span className="withheld">Headline left out of this shared page (EU sanctions on {a.outlet}).</span>;
  return <>{url ? <a href={url} target="_blank" rel="noopener">{a.title}</a> : <span>{a.title}</span>}<Original a={a} /></>;
}

export function WhoWrote({ s, list }: { s: Story; list: number[] }) {
  return (
    <>
      <h2 className="sheet-title">Who wrote that</h2>
      {list.map((n) => {
        const a = s.articles[n - 1];
        return (
          <div className="src" key={n}>
            <span className="who">{a.outlet}</span>
            <span className="meta"><Flag c={a.country} />{cname(a.country)} · {kind(a)}</span>
            <SourceLine a={a} />
          </div>);
      })}
    </>
  );
}

export function useInline(s: Story) {
  const e = useEdition();
  const sheet = useSheet();
  return useMemo(() => {
    const alias: Record<string, string> = { "United States": "US", "U.S.": "US", "United Kingdom": "UK", Britain: "UK" };
    Object.keys(e.flags).forEach((c) => { alias[c] = c; });
    const countryRe = new RegExp("(?<![\\w-])(" + Object.keys(alias).sort((a, b) => b.length - a.length).map(reEsc).join("|") + ")(?![\\w$-])", "g");
    const names = [...new Set(s.articles.flatMap((a) => [a.outlet, SHORT[a.outlet]]).filter(Boolean) as string[])].sort((a, b) => b.length - a.length).map(reEsc);
    const keep = new RegExp("(\".*?\"|\u201c.*?\u201d" + (names.length ? "|" + names.join("|") : "") + ")", "g");

    const flagged = (text: string, k: string): ReactNode[] => text.split(keep).flatMap((part, i) => {
      if (i % 2) return [<Fragment key={`${k}k${i}`}>{part}</Fragment>];
      return part.split(countryRe).map((q, j) => (j % 2 && e.flags[alias[q]]
        ? <Fragment key={`${k}c${i}-${j}`}><Flag c={alias[q]} />{q}</Fragment>
        : <Fragment key={`${k}t${i}-${j}`}>{q}</Fragment>));
    });

    const cite = (raw: string, group: string, k: string): ReactNode => {
      const list = nums(group).filter((n) => s.articles[n - 1]);
      if (!list.length) return <Fragment key={k}>{`[${group}]`}</Fragment>;
      const a = s.articles[list[0] - 1];
      const named = raw.includes(a.outlet) || (!!SHORT[a.outlet] && raw.includes(SHORT[a.outlet]));
      const text = (named ? a.country : SHORT[a.outlet] || a.outlet) + (list.length > 1 ? ` +${list.length - 1}` : "");
      return (
        <button key={k} type="button" className="cite" data-ns={list.join(",")}
          aria-label={`Who wrote that: ${list.map((n) => s.articles[n - 1].outlet).join(", ")}`}
          data-tip={`Who wrote this: ${list.map((n) => s.articles[n - 1].outlet).slice(0, 4).join(", ")}${list.length > 4 ? ` and ${list.length - 4} more` : ""}. Tap for their headlines.`}
          onClick={(ev) => { ev.stopPropagation(); sheet(<WhoWrote s={s} list={list} />); }}>
          {named && <Flag c={a.country} />}{text}
        </button>);
    };

    const inline = (raw: string, k = "x"): ReactNode[] => {
      const out: ReactNode[] = [];
      const re = /\*\*(.+?)\*\*|\[(\d[\d,\s-]*)\]/g;
      let last = 0, m: RegExpExecArray | null, i = 0;
      while ((m = re.exec(raw))) {
        if (m.index > last) out.push(...flagged(raw.slice(last, m.index), `${k}-${i++}`));
        if (m[1] !== undefined) out.push(<strong key={`${k}-b${i++}`}>{inline(m[1], `${k}-in${i}`)}</strong>);
        else out.push(cite(raw, m[2], `${k}-q${i++}`));
        last = re.lastIndex;
      }
      if (last < raw.length) out.push(...flagged(raw.slice(last), `${k}-${i++}`));
      return out;
    };
    return inline;
  }, [e, s, sheet]);
}

/* Small pieces -------------------------------------------------------------------------------------------- */

export function TopBar({ title, back = "Back", onBack, right, close }: { title?: string; back?: string; onBack?: () => void; right?: ReactNode; close?: boolean }) {
  const nav = useNav();
  return (
    <header className="topbar">
      {close
        ? <button type="button" className="iconbtn" aria-label="Close" data-tip="Close" onClick={onBack || nav.dismiss}><Icon name="close" /></button>
        : <button type="button" className="backbtn" data-tip="Go back" onClick={onBack || nav.back}><Icon name="back" />{back}</button>}
      {title && <p className="topbar-title">{title}</p>}
      <span className="topbar-right">{right}</span>
    </header>
  );
}

const ICONS: Record<string, ReactNode> = {
  back: <path d="M15 5l-7 7 7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  today: <><path d="M4 5h13v14H6a2 2 0 0 1-2-2z" /><path d="M17 9h3v8a2 2 0 0 1-2 2" /><path d="M7 9h7M7 13h7M7 17h4" /></>,
  play: <><circle cx="12" cy="12" r="8" /><path d="M4 12h16M12 4c2.5 2.6 2.5 13.4 0 16M12 4c-2.5 2.6-2.5 13.4 0 16" /></>,
  following: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  me: <><circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  share: <><path d="M12 15V3M8 7l4-4 4 4" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  chev: <path d="M9 5l7 7-7 7" />,
  check: <path d="M5 12l5 5 9-10" />,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  search: <><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.6v.2" /></>,
  flame: <path d="M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8z" />,
  book: <><path d="M3.5 5.5C6 4.6 9.2 4.8 12 6.5c2.8-1.7 6-1.9 8.5-1v13c-2.5-.9-5.7-.7-8.5 1-2.8-1.7-6-1.9-8.5-1z" /><path d="M12 6.5v13" /></>,
  snow: <><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" /><path d="M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5" /></>,
  wa: <><path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z" /><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 1c-1 0-2.5-1.5-2.5-2.5l1-1-1-2z" /></>,
};
export function Icon({ name, size = 22 }: { name: keyof typeof ICONS | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

export function Toggle({ id, label, sub, on, onChange, disabled }: { id: string; label: string; sub?: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="toggle-row">
      <label htmlFor={id}><span className="t">{label}</span>{sub && <span className="s">{sub}</span>}</label>
      <input className="tg" type="checkbox" role="switch" id={id} checked={on} disabled={disabled} onChange={(ev) => onChange(ev.target.checked)} />
    </div>
  );
}

export function Tiles({ picks, answers, bets, active, big }: { picks: (number | null)[]; answers: number[]; bets: number[]; active?: number; big?: boolean }) {
  return (
    <div className={`tiles${big ? " big" : ""}`} aria-hidden="true">
      {answers.map((a, i) => <i key={i} className={picks[i] === null ? (i === active ? "now" : "") : (picks[i] === a ? "ok" : "bad") + (bets[i] === 3 ? " hot" : "")} />)}
    </div>
  );
}

export function initials(name: string, email?: string) {
  const src = (name || email || "?").trim();
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] || "?") + (parts[1]?.[0] || "")).toUpperCase();
}

/** Confetti in the page's colours; nothing at all under Reduce Motion. */
export function confetti(n: number) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cols = ["var(--marker)", "var(--red)", "var(--blue)", "var(--ok)"], w = innerWidth, h = innerHeight;
  for (let k = 0; k < n; k++) {
    const d = document.createElement("i");
    d.className = "scrap";
    d.style.background = cols[k % 4];
    const a = Math.random() * Math.PI * 2, far = 120 + Math.random() * 260;
    d.style.setProperty("--x0", w / 2 + "px"); d.style.setProperty("--y0", h * 0.45 + "px");
    d.style.setProperty("--x1", w / 2 + Math.cos(a) * far + "px"); d.style.setProperty("--y1", h * 0.45 + Math.sin(a) * far + 140 + "px");
    d.style.setProperty("--r", Math.round(Math.random() * 720 - 360) + "deg"); d.style.setProperty("--t", (0.8 + Math.random() * 0.6).toFixed(2) + "s");
    document.body.appendChild(d);
    window.setTimeout(() => d.remove(), 1500);
  }
}

export function haptic(pattern: number | number[]) {
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch { /* not supported */ }
}

export async function shareOrCopy(text: string, url?: string): Promise<"shared" | "copied" | "failed"> {
  try {
    if (navigator.share) { await navigator.share({ text, url }); return "shared"; }
  } catch (err) {
    if ((err as Error).name === "AbortError") return "failed";
  }
  try { await navigator.clipboard.writeText(url && !text.includes(url) ? `${text}\n${url}` : text); return "copied"; } catch { return "failed"; }
}
