import { useState } from "react";
import type { Photo } from "./types";

/* Story photos: free-licence file photos of the place or thing a story is about, from Wikimedia Commons, always
   shown with their credit (who took it, the licence, and where it's from), as the licences ask. A photo that
   doesn't load (offline, say) is left out together with its credit. */

/** The photo at a standard Wikimedia width (https://w.wiki/GHai): 330, 500 or 960 px. */
export const photoAt = (p: Photo, w: 330 | 500 | 960) => (w === 960 ? p.src : p.src.replace("/960px-", `/${w}px-`));
/** The same photo at 500 and 960 px, so each phone loads the size its screen needs. */
export const photoSet = (p: Photo) => `${photoAt(p, 500)} 500w, ${photoAt(p, 960)} 960w`;
const SIZES = "(max-width: 640px) 92vw, 600px";

const safe = (u?: string) => (u && /^https:\/\//.test(u) ? u : undefined);

/** The full credit as plain text, for inside a card (a card is one big button, so no links there; the story's own
 *  page has the credit with links). */
export function creditText(p: Photo) {
  return `File photo of ${p.of}. Photo: ${p.by}, ${p.lic}, via Wikimedia Commons, cropped.`;
}

/** The full credit, with links to the photo's page and its licence. */
export function PhotoCredit({ p, cropped }: { p: Photo; cropped?: boolean }) {
  const page = safe(p.page), lic = safe(p.licUrl);
  return (
    <p className="photocredit">
      File photo of {p.of}. Photo: {page ? <a href={page} target="_blank" rel="noopener">{p.by}</a> : p.by},{" "}
      {lic ? <a href={lic} target="_blank" rel="noopener">{p.lic}</a> : p.lic}, via Wikimedia Commons{cropped ? ", cropped" : ""}.
    </p>
  );
}

/** A big photo with its credit underneath: the lead story and the top of a story's page. */
export function PhotoFigure({ p, className = "" }: { p: Photo; className?: string }) {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return (
    <figure className={`photo-fig ${className}`}>
      <img src={photoAt(p, 960)} srcSet={photoSet(p)} sizes={SIZES} width={p.w} height={p.h || Math.round(p.w * 0.66)}
        alt={`File photo of ${p.of}`} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setOk(false)} />
      <figcaption><PhotoCredit p={p} cropped /></figcaption>
    </figure>
  );
}

/** A story card's photo: as big as the lead story's, across the top of the card, with the credit under it.
 *  `onGone` lets the card drop the photo and its credit if it doesn't load. */
export function CardPhoto({ p, onGone }: { p: Photo; onGone: () => void }) {
  return (
    <span className="slip-photo">
      <img src={photoAt(p, 960)} srcSet={photoSet(p)} sizes={SIZES} width={p.w} height={p.h || Math.round(p.w * 0.66)}
        alt={`File photo of ${p.of}`} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={onGone} />
      <span className="photocredit">{creditText(p)}</span>
    </span>
  );
}
