import { useState } from "react";
import type { Photo } from "./types";

/* Story photos: free-licence file photos of the place or thing a story is about, from Wikimedia Commons, always
   shown with their credit (who took it, the licence, and where it's from), as the licences ask. A photo that
   doesn't load (offline, say) is left out together with its credit. */

/** The photo at a standard Wikimedia width: 960 for big photos, 330 for small cards (https://w.wiki/GHai). */
export const photoAt = (p: Photo, w: 330 | 960) => (w === 960 ? p.src : p.src.replace("/960px-", "/330px-"));

const safe = (u?: string) => (u && /^https:\/\//.test(u) ? u : undefined);

/** "Photo: Wikipedro · CC BY-SA 4.0 · Wikimedia Commons": the short credit, plain text (for inside a card button). */
export function shortCredit(p: Photo) {
  return `Photo: ${p.by} · ${p.lic} · Wikimedia Commons`;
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
      <img src={photoAt(p, 960)} width={p.w} height={p.h || Math.round(p.w * 0.66)} alt={`File photo of ${p.of}`}
        loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setOk(false)} />
      <figcaption><PhotoCredit p={p} cropped /></figcaption>
    </figure>
  );
}

/** A small square photo for a story card; `onGone` lets the card drop the credit too if it doesn't load. */
export function PhotoThumb({ p, onGone }: { p: Photo; onGone: () => void }) {
  return (
    <img className="thumb" src={photoAt(p, 330)} width={80} height={80} alt="" aria-hidden="true"
      loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={onGone} />
  );
}
