/**
 * News Lens share cards: a story as a picture, and a short link that opens it in the app.
 *
 *   /n/s4303           the link people share. Link previews (WhatsApp, iMessage, X, Facebook…) read its tags and
 *                      show card.png; people who tap it go straight to the story in the app (app/n/[sid]/route.ts).
 *   /n/s4303/card.png  1200 x 630, the link preview.
 *   /n/s4303/post.png  1080 x 1350, for posting the picture itself (Instagram, WhatsApp status) from the app.
 *
 * Both pictures are drawn from the site's own /news/live.json and /news/more.json, so they always match the app:
 * the headline News Lens wrote, where the coverage splits, and the map of who covered it. No publisher's headline
 * is copied onto a picture. A story that has dropped off the list gets the plain News Lens card.
 * A story with a photo (a free-licence file photo from Wikimedia Commons, chosen by the pipeline) gets it on both
 * pictures, with its credit printed on the photo.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { LAND } from "@/news-lens/src/land";
import { canon, cname, countries, keyLine, mainCountry, mix, topicColor } from "@/news-lens/src/lib";
import type { Photo, Story } from "@/news-lens/src/types";

export const SID = /^s\d{1,9}$/;
export const TAGLINE = "One story, the whole world's press.";

interface Feed { update?: string; stories?: Story[]; flags?: Record<string, string>; places?: Record<string, [number, number]> }
export interface Found { s: Story; flags: Record<string, string>; places: Record<string, [number, number]>; update: string }

async function getFeed(url: string): Promise<Feed | null> {
  try {
    // Always the latest update: a cached copy could be from before a story appeared, and turn its picture into the
    // plain card. The pictures and the link page are cached by the CDN instead (see the Cache-Control headers).
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) return null;
    return (await r.json()) as Feed;
  } catch {
    return null;
  }
}

/** The story with this id in the latest update (the top stories first, then the rest of the ranking). */
export async function findStory(origin: string, sid: string): Promise<Found | null> {
  const [live, more] = await Promise.all([getFeed(`${origin}/news/live.json`), getFeed(`${origin}/news/more.json`)]);
  const s = live?.stories?.find((x) => x.sid === sid) || more?.stories?.find((x) => x.sid === sid);
  if (!s) return null;
  return { s, flags: { ...(more?.flags || {}), ...(live?.flags || {}) }, places: live?.places || {}, update: live?.update || more?.update || "" };
}

/** "29 articles · 21 news sources · 15 countries" */
export function counts(s: Story): string {
  const outlets = s.outlets || new Set(s.articles.map((a) => a.outlet)).size;
  return `${s.articles.length} articles · ${outlets} news sources · ${countries(s).length} countries`;
}

/** Where coverage splits, as one short line ("Length of career."), or "" for stories without a comparison. */
export function splitLine(s: Story): string {
  return s.body ? keyLine(s).replace(/\*\*/g, "").replace(/\s*\[[\d,\s-]+\]/g, "") : "";
}

/** The words for link previews: what the story is and where the world's press splits on it. */
export function describe(s: Story): string {
  const k = splitLine(s);
  return `${counts(s)}.${k ? ` Where they split: ${k}` : ""} See how the whole world told it.`;
}

/* Drawing ----------------------------------------------------------------------------------------------------- */

const INK = "#1C1259", INK2 = "#4A4580", MINT = "#B9F2E4", MARKER = "#FFE234", RED = "#F0246E", SEA = "#58C7F3";

const FONT_FILES: [string, string, 400 | 500 | 700 | 800][] = [
  ["Newsreader", "newsreader-latin-700-normal.woff", 700], ["Newsreader", "newsreader-latin-ext-700-normal.woff", 700],
  ["Bricolage", "bricolage-grotesque-latin-400-normal.woff", 400], ["Bricolage", "bricolage-grotesque-latin-ext-400-normal.woff", 400],
  ["Bricolage", "bricolage-grotesque-latin-800-normal.woff", 800], ["Bricolage", "bricolage-grotesque-latin-ext-800-normal.woff", 800],
  ["DM Mono", "dm-mono-latin-500-normal.woff", 500], ["DM Mono", "dm-mono-latin-ext-500-normal.woff", 500],
];
let fontsP: Promise<{ name: string; data: Buffer; weight: 400 | 500 | 700 | 800; style: "normal" }[]> | null = null;
function fonts() {
  fontsP = fontsP || Promise.all(FONT_FILES.map(async ([name, file, weight]) =>
    ({ name, data: await readFile(join(process.cwd(), "lib", "lens", "fonts", file)), weight, style: "normal" as const })));
  return fontsP;
}

const svgURI = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

/** The coverage map, as the app draws it: a red circle per country (bigger, more articles), dashed rings on the
 *  countries the story is about. Same projection as the app: x = longitude + 130, y = 75 - latitude. */
function mapSVG(s: Story, places: Record<string, [number, number]>): string {
  const cs = countries(s).filter(([k]) => places[k]);
  const size: Record<string, number> = {};
  cs.forEach(([k, n]) => { size[k] = Math.max(2.4, 2.3 * Math.sqrt(n)); });
  const dots = cs.map(([k]) => {
    const [lon, lat] = places[k];
    return /in exile/.test(k)
      ? `<circle cx="${lon + 130}" cy="${75 - lat}" r="${size[k].toFixed(1)}" fill="none" stroke="${RED}" stroke-width="1.4"/>`
      : `<circle cx="${lon + 130}" cy="${75 - lat}" r="${size[k].toFixed(1)}" fill="${RED}" fill-opacity=".82" stroke="${INK}" stroke-width=".6"/>`;
  }).join("");
  const rings = [...new Set((s.involved || []).map(canon))].filter((k) => places[k]).map((k) => {
    const [lon, lat] = places[k];
    return `<circle cx="${lon + 130}" cy="${75 - lat}" r="${((size[k] || 2) + 2.6).toFixed(1)}" fill="none" stroke="${INK}" stroke-width="1.1" stroke-dasharray="2 1.4"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 113" width="1120" height="452">` +
    `<rect width="280" height="113" fill="${SEA}"/><path d="${LAND}" fill="#fff" stroke="${INK}" stroke-width=".35"/>${dots}${rings}</svg>`;
}

function trim(t: string, max: number) {
  return t.length <= max ? t : t.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
}

function Brand({ size }: { size: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      <span style={{ fontWeight: 800, fontSize: size, letterSpacing: -0.5 }}>News</span>
      <span style={{ fontWeight: 800, fontSize: size, letterSpacing: -0.5, background: MARKER, padding: `0 ${Math.round(size / 5)}px`, marginLeft: Math.round(size / 5) }}>Lens</span>
    </div>
  );
}

function Label({ children, size, color = INK2 }: { children: string; size: number; color?: string }) {
  return <span style={{ fontFamily: "DM Mono", fontWeight: 500, fontSize: size, letterSpacing: size * 0.08, textTransform: "uppercase", color }}>{children}</span>;
}

/** The rank, on the flag of the country the story is most about (as in the app). */
function Rank({ n, flag, size }: { n: number; flag?: string; size: number }) {
  return (
    <div style={{ display: "flex", position: "relative", width: size, height: size, borderRadius: size, overflow: "hidden", border: `${Math.round(size / 18)}px solid ${INK}`, background: "#fff", alignItems: "center", justifyContent: "center" }}>
      {flag && <img src={svgURI(flag)} width={Math.round(size * 1.34)} height={size} style={{ position: "absolute", left: -Math.round(size * 0.17), top: 0 }} alt="" />}
      {flag && <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: size, height: size, background: "rgba(10,6,40,.32)" }} />}
      <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: size - 2 * Math.round(size / 18), height: size - 2 * Math.round(size / 18), alignItems: "center", justifyContent: "center" }}>
        <span style={{ fontWeight: 800, fontSize: Math.round(size * 0.46), color: flag ? "#fff" : INK, lineHeight: 1, textShadow: flag ? "0 0 4px #000, 1px 1px 0 #000" : "none" }}>{String(n)}</span>
      </div>
    </div>
  );
}

function Topic({ t, size }: { t?: string; size: number }) {
  if (!t) return null;
  return <span style={{ display: "flex", fontFamily: "DM Mono", fontWeight: 500, fontSize: size, letterSpacing: size * 0.06, textTransform: "uppercase", color: "#fff", background: topicColor(t), padding: `${Math.round(size / 3)}px ${Math.round(size * 0.8)}px`, borderRadius: 999 }}>{t}</span>;
}

function MostFrom({ s, flags, size, max }: { s: Story; flags: Record<string, string>; size: number; max: number }) {
  const top = countries(s).slice(0, max);
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center" }}>
      <span style={{ display: "flex", marginRight: size * 0.7 }}><Label size={Math.round(size * 0.72)}>Most from</Label></span>
      {top.map(([k, n]) => (
        <span key={k} style={{ display: "flex", alignItems: "center", marginRight: size * 0.9, fontSize: size }}>
          {flags[k] && <img src={svgURI(flags[k])} width={Math.round(size * 1.33)} height={size} style={{ borderRadius: 4, marginRight: size * 0.35 }} alt="" />}
          <span>{cname(k)}</span><span style={{ fontWeight: 800, marginLeft: size * 0.3 }}>{String(n)}</span>
        </span>
      ))}
    </div>
  );
}

const OWNERS: [string, string, string][] = [["state", "State-run", "#eb6834"], ["public", "Public broadcaster", "#1baf7a"], ["private", "Private", "#7a5cd6"], ["nonprofit", "Nonprofit", "#e87ba4"]];

/** Who owns the news sources that covered it (counted by article, as in the app), for stories without a comparison. */
function Owners({ s, size, width }: { s: Story; size: number; width: number }) {
  const own = mix(s.articles).own, parts = OWNERS.filter(([k]) => (own[k] || 0) > 0), n = parts.reduce((t, [k]) => t + own[k], 0) || 1;
  return (
    <div style={{ display: "flex", flexDirection: "column", background: "#fff", border: `${Math.round(size / 6)}px solid ${INK}`, borderRadius: size, padding: `${Math.round(size * 0.8)}px ${size}px`, boxShadow: `${Math.round(size / 3)}px ${Math.round(size / 3)}px 0 ${INK}` }}>
      <Label size={Math.round(size * 0.85)}>Who owns the news sources</Label>
      <div style={{ display: "flex", marginTop: Math.round(size * 0.5), width, height: Math.round(size * 1.2), borderRadius: 8, overflow: "hidden", border: `2px solid ${INK}` }}>
        {parts.map(([k, , c]) => <div key={k} style={{ display: "flex", width: Math.round(((width - 4) * own[k]) / n), height: "100%", background: c }} />)}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", marginTop: Math.round(size * 0.5) }}>
        {parts.map(([k, name, c]) => (
          <span key={k} style={{ display: "flex", alignItems: "center", marginRight: size, fontSize: size }}>
            <span style={{ display: "flex", width: Math.round(size * 0.7), height: Math.round(size * 0.7), borderRadius: 3, background: c, marginRight: Math.round(size * 0.3) }} />
            <span>{name}</span><span style={{ fontWeight: 800, marginLeft: Math.round(size * 0.3) }}>{String(own[k])}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function titleSize(t: string, big: number) {
  return t.length <= 48 ? big : t.length <= 80 ? Math.round(big * 0.86) : Math.round(big * 0.74);
}

function plainCard(w: number, h: number) {
  return (
    <div style={{ width: w, height: h, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", background: MINT, color: INK, fontFamily: "Bricolage" }}>
      <Brand size={Math.round(w / 12)} />
      <div style={{ display: "flex", marginTop: 28, fontFamily: "Newsreader", fontWeight: 700, fontSize: Math.round(w / 26) }}>{TAGLINE}</div>
      <div style={{ display: "flex", marginTop: 18 }}><Label size={Math.round(w / 50)}>qualiteknik.site/lens</Label></div>
    </div>
  );
}

/** card.png: 1200 x 630, for link previews. */
function wide(f: Found) {
  const { s, flags, places } = f;
  const title = trim(s.title, 110), k = splitLine(s), main = mainCountry(s);
  return (
    <div style={{ width: 1200, height: 630, display: "flex", background: MINT, color: INK, fontFamily: "Bricolage", padding: 44 }}>
      <div style={{ display: "flex", flexDirection: "column", width: 600, height: 542 }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <Brand size={36} />
          <span style={{ display: "flex", marginLeft: 22 }}><Label size={17}>How the world told it</Label></span>
        </div>
        <div style={{ display: "flex", alignItems: "center", marginTop: 30 }}>
          {s.rank ? <Rank n={s.rank} flag={main ? flags[main] || flags[canon(main)] : undefined} size={58} /> : null}
          {s.rank ? <span style={{ display: "flex", marginLeft: 14, marginRight: 16 }}><Label size={16} color={INK}>Right now</Label></span> : null}
          <Topic t={s.topic} size={16} />
        </div>
        <div style={{ display: "flex", marginTop: 22, fontFamily: "Newsreader", fontWeight: 700, fontSize: titleSize(title, 54), lineHeight: 1.08, letterSpacing: -0.5 }}>{title}</div>
        {k ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 22 }}>
            <Label size={16}>Where they split</Label>
            <span style={{ display: "flex", marginTop: 6, fontWeight: 800, fontSize: 30, lineHeight: 1.15 }}>{trim(k, 90)}</span>
          </div>
        ) : <div style={{ display: "flex", marginTop: 26 }}><Owners s={s} size={20} width={540} /></div>}
        <div style={{ display: "flex", marginTop: "auto" }}><Label size={17} color={INK}>{counts(s)}</Label></div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", width: 468, marginLeft: 44, height: 542 }}>
        <div style={{ display: "flex", border: `3px solid ${INK}`, borderRadius: 18, overflow: "hidden", boxShadow: `6px 6px 0 ${INK}` }}>
          <img src={svgURI(mapSVG(s, places))} width={462} height={186} alt="" />
        </div>
        <div style={{ display: "flex", marginTop: 22 }}><MostFrom s={s} flags={flags} size={22} max={4} /></div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: "auto", background: "#fff", border: `3px solid ${INK}`, borderRadius: 18, padding: "16px 20px", boxShadow: `6px 6px 0 ${INK}` }}>
          <span style={{ fontWeight: 800, fontSize: 25 }}>See every headline, side by side</span>
          <span style={{ display: "flex", marginTop: 4 }}><Label size={16}>qualiteknik.site/lens</Label></span>
        </div>
      </div>
    </div>
  );
}

/** post.png: 1080 x 1350 (4:5), for posting the picture itself. */
function tall(f: Found) {
  const { s, flags, places } = f;
  const title = trim(s.title, 120), k = splitLine(s), main = mainCountry(s), m = mix(s.articles);
  const west = Math.round((100 * m.west) / Math.max(1, m.n));
  return (
    <div style={{ width: 1080, height: 1350, display: "flex", flexDirection: "column", background: MINT, color: INK, fontFamily: "Bricolage", padding: "60px 64px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Brand size={48} />
        <Label size={22}>How the world told it</Label>
      </div>
      <div style={{ display: "flex", alignItems: "center", marginTop: 44 }}>
        {s.rank ? <Rank n={s.rank} flag={main ? flags[main] || flags[canon(main)] : undefined} size={76} /> : null}
        {s.rank ? <span style={{ display: "flex", marginLeft: 18, marginRight: 22 }}><Label size={21} color={INK}>Right now</Label></span> : null}
        <Topic t={s.topic} size={21} />
      </div>
      <div style={{ display: "flex", marginTop: 28, fontFamily: "Newsreader", fontWeight: 700, fontSize: titleSize(title, 76), lineHeight: 1.06, letterSpacing: -1 }}>{title}</div>
      {k ? (
        <div style={{ display: "flex", flexDirection: "column", marginTop: 36, background: "#fff", border: `4px solid ${INK}`, borderRadius: 24, padding: "22px 28px", boxShadow: `8px 8px 0 ${INK}` }}>
          <Label size={21}>Where they split</Label>
          <span style={{ display: "flex", marginTop: 8, fontWeight: 800, fontSize: 42, lineHeight: 1.12 }}>{trim(k, 90)}</span>
        </div>
      ) : <div style={{ display: "flex", marginTop: 36 }}><Owners s={s} size={26} width={884} /></div>}
      <div style={{ display: "flex", marginTop: 36, border: `4px solid ${INK}`, borderRadius: 24, overflow: "hidden", boxShadow: `8px 8px 0 ${INK}` }}>
        <img src={svgURI(mapSVG(s, places))} width={944} height={381} alt="" />
      </div>
      <div style={{ display: "flex", marginTop: 26 }}><MostFrom s={s} flags={flags} size={28} max={4} /></div>
      <div style={{ display: "flex", marginTop: 14 }}><Label size={22} color={INK}>{`${counts(s)} · ${west}% Western`}</Label></div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "auto", background: MARKER, border: `4px solid ${INK}`, borderRadius: 24, padding: "20px 28px" }}>
        <span style={{ fontWeight: 800, fontSize: 34 }}>See every headline, side by side</span>
        <Label size={22} color={INK}>qualiteknik.site/lens</Label>
      </div>
    </div>
  );
}

/* Photos ------------------------------------------------------------------------------------------------------ */

const PHOTO_HOSTS = new Set(["thumb.wikimedia.org", "upload.wikimedia.org"]);
const PHOTO_UA = "NewsLens/1.0 (https://www.qualiteknik.site/lens; share pictures)";

/** The story's photo as a data URI, or null. Only Wikimedia's own thumbnails, fetched with a User-Agent as
 *  Wikimedia asks; a photo that is slow or missing just leaves the picture without it. */
async function photoData(s: Story): Promise<string | null> {
  let u: URL;
  try { u = new URL(s.photo?.src || ""); } catch { return null; }
  if (u.protocol !== "https:" || !PHOTO_HOSTS.has(u.hostname) || !u.pathname.includes("/960px-")) return null;
  try {
    const r = await fetch(u, { headers: { "User-Agent": PHOTO_UA }, signal: AbortSignal.timeout(8000), next: { revalidate: 86400 } });
    if (!r.ok || !(r.headers.get("content-type") || "").startsWith("image/jpeg")) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length && b.length < 3_000_000 ? `data:image/jpeg;base64,${b.toString("base64")}` : null;
  } catch {
    return null;
  }
}

/** The credit printed on the photo: what it shows, who took it, the licence, and where it's from. */
const credit = (p: Photo) => `File photo of ${p.of} · Photo: ${p.by} · ${p.lic} · Wikimedia Commons, cropped`;

function PhotoBox({ img, p, w, h, size }: { img: string; p: Photo; w: number; h: number; size: number }) {
  return (
    <div style={{ display: "flex", position: "relative", width: w, height: h, overflow: "hidden" }}>
      <img src={img} width={w} height={h} style={{ objectFit: "cover" }} alt="" />
      <div style={{ display: "flex", position: "absolute", left: 0, bottom: 0, width: w, padding: `${Math.round(size * 0.55)}px ${size}px`, background: "rgba(28,18,89,.84)" }}>
        <span style={{ fontFamily: "DM Mono", fontWeight: 500, fontSize: size, lineHeight: 1.3, color: "#fff" }}>{credit(p)}</span>
      </div>
    </div>
  );
}

function MapBox({ s, places, w, edge }: { s: Story; places: Record<string, [number, number]>; w: number; edge: number }) {
  const h = Math.round((w * 113) / 280);
  return (
    <div style={{ display: "flex", flex: "none", border: `${edge}px solid ${INK}`, borderRadius: edge * 5, overflow: "hidden", boxShadow: `${edge * 2}px ${edge * 2}px 0 ${INK}` }}>
      <img src={svgURI(mapSVG(s, places))} width={w} height={h} alt="" />
    </div>
  );
}

/** card.png with a photo: the photo down the left, the story on the right. */
function widePhoto(f: Found, img: string) {
  const { s, flags, places } = f, p = s.photo as Photo;
  const title = trim(s.title, 100), k = splitLine(s), main = mainCountry(s);
  return (
    <div style={{ width: 1200, height: 630, display: "flex", background: MINT, color: INK, fontFamily: "Bricolage" }}>
      <div style={{ display: "flex", flex: "none", width: 474, height: 630, borderRight: `4px solid ${INK}` }}>
        <PhotoBox img={img} p={p} w={470} h={630} size={13} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", width: 726, height: 630, padding: "34px 40px 30px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Brand size={32} />
          <Label size={15}>How the world told it</Label>
        </div>
        <div style={{ display: "flex", alignItems: "center", marginTop: 22 }}>
          {s.rank ? <Rank n={s.rank} flag={main ? flags[main] || flags[canon(main)] : undefined} size={50} /> : null}
          {s.rank ? <span style={{ display: "flex", marginLeft: 12, marginRight: 14 }}><Label size={14} color={INK}>Right now</Label></span> : null}
          <Topic t={s.topic} size={14} />
        </div>
        <div style={{ display: "flex", marginTop: 16, fontFamily: "Newsreader", fontWeight: 700, fontSize: titleSize(title, 46), lineHeight: 1.08, letterSpacing: -0.5 }}>{title}</div>
        {k ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 14 }}>
            <Label size={14}>Where they split</Label>
            <span style={{ display: "flex", marginTop: 4, fontWeight: 800, fontSize: 25, lineHeight: 1.15 }}>{trim(k, 80)}</span>
          </div>
        ) : null}
        <div style={{ display: "flex", alignItems: "flex-end", marginTop: "auto" }}>
          <MapBox s={s} places={places} w={292} edge={3} />
          <div style={{ display: "flex", flexDirection: "column", marginLeft: 22, width: 330 }}>
            <MostFrom s={s} flags={flags} size={16} max={3} />
            <span style={{ display: "flex", marginTop: 8 }}><Label size={13} color={INK}>{counts(s)}</Label></span>
            <span style={{ display: "flex", marginTop: 8 }}><Label size={13}>qualiteknik.site/lens</Label></span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** post.png with a photo: the photo across the top, the story below it. */
function tallPhoto(f: Found, img: string) {
  const { s, flags, places } = f, p = s.photo as Photo;
  const title = trim(s.title, 110), k = splitLine(s), main = mainCountry(s), m = mix(s.articles);
  const west = Math.round((100 * m.west) / Math.max(1, m.n));
  return (
    <div style={{ width: 1080, height: 1350, display: "flex", flexDirection: "column", background: MINT, color: INK, fontFamily: "Bricolage" }}>
      <div style={{ display: "flex", position: "relative", flex: "none", width: 1080, height: 475, borderBottom: `5px solid ${INK}` }}>
        <PhotoBox img={img} p={p} w={1080} h={470} size={18} />
        <div style={{ display: "flex", position: "absolute", left: 40, top: 34, background: "#fff", border: `4px solid ${INK}`, borderRadius: 18, padding: "8px 16px", boxShadow: `6px 6px 0 ${INK}` }}>
          <Brand size={40} />
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "34px 64px 50px" }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          {s.rank ? <Rank n={s.rank} flag={main ? flags[main] || flags[canon(main)] : undefined} size={68} /> : null}
          {s.rank ? <span style={{ display: "flex", marginLeft: 16, marginRight: 20 }}><Label size={19} color={INK}>Right now</Label></span> : null}
          <Topic t={s.topic} size={19} />
          <span style={{ display: "flex", marginLeft: "auto" }}><Label size={19}>How the world told it</Label></span>
        </div>
        <div style={{ display: "flex", marginTop: 22, fontFamily: "Newsreader", fontWeight: 700, fontSize: titleSize(title, 66), lineHeight: 1.06, letterSpacing: -1 }}>{title}</div>
        {k ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 26, background: "#fff", border: `4px solid ${INK}`, borderRadius: 22, padding: "18px 26px", boxShadow: `8px 8px 0 ${INK}` }}>
            <Label size={19}>Where they split</Label>
            <span style={{ display: "flex", marginTop: 6, fontWeight: 800, fontSize: 36, lineHeight: 1.12 }}>{trim(k, 80)}</span>
          </div>
        ) : <div style={{ display: "flex", marginTop: 26 }}><Owners s={s} size={22} width={888} /></div>}
        <div style={{ display: "flex", alignItems: "flex-start", marginTop: 30 }}>
          <MapBox s={s} places={places} w={516} edge={4} />
          <div style={{ display: "flex", flexDirection: "column", marginLeft: 30, width: 400 }}>
            <MostFrom s={s} flags={flags} size={23} max={4} />
            <span style={{ display: "flex", marginTop: 12 }}><Label size={18} color={INK}>{`${counts(s)} · ${west}% Western`}</Label></span>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "auto", background: MARKER, border: `4px solid ${INK}`, borderRadius: 22, padding: "18px 26px" }}>
          <span style={{ fontWeight: 800, fontSize: 32 }}>See every headline, side by side</span>
          <Label size={20} color={INK}>qualiteknik.site/lens</Label>
        </div>
      </div>
    </div>
  );
}

export type CardKind = "card" | "post";
export const CARD_SIZE: Record<CardKind, [number, number]> = { card: [1200, 630], post: [1080, 1350] };

/** The picture for a story (or the plain News Lens card when the story isn't in the latest update). */
export async function renderCard(kind: CardKind, f: Found | null): Promise<ImageResponse> {
  const [w, h] = CARD_SIZE[kind];
  const img = f?.s.photo ? await photoData(f.s) : null;
  const body = !f ? plainCard(w, h) : img ? (kind === "card" ? widePhoto(f, img) : tallPhoto(f, img)) : kind === "card" ? wide(f) : tall(f);
  return new ImageResponse(body, {
    width: w, height: h, fonts: await fonts(),
    headers: { "Cache-Control": f ? "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400" : "public, max-age=60, s-maxage=60" },
  });
}
