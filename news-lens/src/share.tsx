import { useEffect, useState } from "react";
import type { Story } from "./types";
import { Icon, shareOrCopy } from "./ui";

/* Sharing a story: a picture of how the world told it (drawn by the site at /n/<sid>/post.png), and a short link
   (/n/<sid>) that shows a preview card in WhatsApp, iMessage and the rest, and opens the story in the app. */

export const storyLink = (sid: string) => `${location.origin}/n/${sid}`;

export function ShareSheet({ s, update }: { s: Story; update?: string }) {
  const link = storyLink(s.sid);
  const src = `/n/${s.sid}/post.png${update ? `?v=${encodeURIComponent(update)}` : ""}`;
  const name = `news-lens-${s.sid}.png`;
  const [file, setFile] = useState<File | null>(null);
  const [pic, setPic] = useState("");
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState("");

  // Fetch the picture as soon as the sheet opens, so "Share picture" can hand it over straight away
  // (phones only allow sharing right after a tap).
  useEffect(() => {
    let gone = false, made = "";
    fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status))))).then((b) => {
      if (gone) return;
      made = URL.createObjectURL(b);
      setPic(made);
      setFile(new File([b], name, { type: "image/png" }));
    }).catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [src, name]);

  const text = `${s.title}: how the world's press told it, on News Lens`;
  const canFiles = !!file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  const sharePicture = async () => {
    if (!file) return;
    try { await navigator.share({ files: [file], text: `${text} ${link}` }); setNote(""); }
    catch (err) { if ((err as Error).name !== "AbortError") setNote("Couldn't share the picture from here. Save it, then post it from the app you want."); }
  };
  const shareLink = async () => {
    const r = await shareOrCopy(text, link);
    setNote(r === "copied" ? "Link copied. Paste it into a message." : r === "failed" ? "" : "");
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setNote("Link copied. Paste it into a message."); }
    catch { setNote(link); }
  };

  return (
    <div className="sharesheet">
      <h2 className="sheet-title">Share this story</h2>
      <div className="sharepic">
        {pic ? <img src={pic} alt={`Picture to share: ${s.title}, with where the world's press splits and a map of who covered it`} />
          : <p className="fine">{failed ? "The picture didn't load. The link still works." : "Drawing the picture…"}</p>}
      </div>
      <div className="sharebtns">
        {canFiles && <button type="button" className="btn primary" onClick={sharePicture}><Icon name="share" size={18} /> Share picture</button>}
        <a className="btn wa" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`} target="_blank" rel="noopener"><Icon name="wa" size={18} /> WhatsApp</a>
        <button type="button" className="btn" onClick={shareLink}><Icon name="share" size={18} /> Share link</button>
        <button type="button" className="btn" onClick={copy}><Icon name="copy" size={18} /> Copy link</button>
        {pic && <a className="btn" href={pic} download={name}>Save picture</a>}
      </div>
      <p className="fine">For Instagram: tap Share picture and pick Instagram, or save the picture and post it from Instagram. The link opens this story, with a preview card in chats.</p>
      <p className="fine center" aria-live="polite">{note}</p>
    </div>
  );
}
