import { useState } from "react";
import { briefText, cname, dayLabel, followables, isTopicFollow, keyLine, storyMatches, TOPICS, topicColor, topicFollow } from "../lib";
import { setAlerts, setBrief, setPushOn, toggleFollow, useLocal } from "../store";
import { disablePush, enablePush, isIOS, isStandalone, joinBrief, pushSupported, useAccount, useSyncPrefs } from "../supa";
import { useNav } from "../nav";
import { APP_URL } from "../config";
import { Ed, EdFace, Flag, Icon, TopBar, Toggle, useEdition } from "../ui";

/** The Following tab: places and topics to follow, and the alerts that go with them. */
export default function Following() {
  const e = useEdition();
  const nav = useNav();
  const { app } = useLocal();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [more, setMore] = useState(false);
  useSyncPrefs(JSON.stringify([app.follows, app.alerts]));

  const { countries, regions } = followables(e);
  const shown = more ? countries : countries.slice(0, 14);
  const extra = app.follows.filter((f) => !isTopicFollow(f) && !countries.some(([c]) => c === f) && !regions.includes(f));
  const today = e.stories.map((s) => [s, storyMatches(s, app.follows)] as const).filter(([, m]) => m);

  const turnOn = async () => {
    setBusy(true); setMsg("");
    try { await enablePush(); setPushOn(true); setMsg("Alerts are on."); }
    catch (x) { setMsg((x as Error).message); }
    finally { setBusy(false); }
  };
  const turnOff = async () => {
    setBusy(true);
    try { await disablePush(); } catch { /* already gone */ }
    setPushOn(false); setBusy(false); setMsg("Alerts are off.");
  };
  const chip = (place: string, label: string) => {
    const on = app.follows.includes(place), topic = isTopicFollow(place);
    return <button key={place} type="button" className={`chip big${topic ? " topicchip" : ""}`} aria-pressed={on} onClick={() => toggleFollow(place)}
      style={topic ? { ["--g" as string]: topicColor(label) } : undefined}
      data-tip={on ? `Stop following ${label}` : `Follow ${label}: its stories move up your front page, and big updates can send you an alert`}>
      {e.flags[place] ? <Flag c={place} /> : null}{on ? <Icon name="check" size={15} /> : <Icon name="plus" size={15} />}{label}</button>;
  };

  return (
    <div className="scroll">
      <header className="mast"><p className="brand">Following</p></header>
      <div className="pad">
        <p className="dek">Follow the places and topics you care about. Their stories move up your front page, and you can get an alert when one of them gets a big update.</p>

        <h2 className="sub">Topics</h2>
        <div className="chips wrap">{TOPICS.map((tp) => chip(topicFollow(tp), tp))}</div>

        <h2 className="sub">Countries in the news</h2>
        <div className="chips wrap">{[...extra.map((c) => chip(c, cname(c))), ...shown.map(([c]) => chip(c, cname(c)))]}</div>
        {countries.length > 14 && <button type="button" className="linkish" onClick={() => setMore(!more)}>{more ? "Fewer" : `All ${countries.length} countries`}</button>}
        <h2 className="sub">Regions</h2>
        <div className="chips wrap">{regions.map((r) => chip(r, r))}</div>

        {app.follows.length > 0 && (
          <section className="block">
            <h2>In the news now</h2>
            {today.length ? (
              <ul className="minis">{today.map(([s, m]) => (
                <li key={s.sid}><button type="button" className="slip mini" onClick={() => nav.push({ name: "story", sid: s.sid })}><span className="tag-follow">{m}</span><span className="hl">{s.title}</span></button></li>))}</ul>
            ) : <p className="fine">Nothing about what you follow in the news right now. Stories are regrouped every two hours.</p>}
          </section>)}

        <section className="card alerts">
          <p className="label">Alerts</p>
          {!pushSupported() && isIOS() && !isStandalone()
            ? <p className="fine">On iPhone, alerts work once News Lens is on your Home Screen: tap Share, then Add to Home Screen, then open it from there.</p>
            : !pushSupported() ? <p className="fine">This browser can't show alerts. Chrome on Android, or the installed app, can.</p> : null}
          <Toggle id="al-brk" label="Big updates" sub="A story about a place or topic you follow is new and widely covered, or many more news sources pick it up. Two a day at most, never between 10 PM and 7 AM." on={app.alerts.breaking} onChange={(v) => setAlerts({ breaking: v })} />
          <Toggle id="al-split" label="Morning pick" sub="Once a day: the biggest story about something you follow, and how the world told it." on={app.alerts.split} onChange={(v) => setAlerts({ split: v })} />
          <Toggle id="al-rem" label="Game reminder" sub="Once a day, after the morning edition lands, only if you haven't played." on={app.alerts.reminder} onChange={(v) => setAlerts({ reminder: v })} />
          {pushSupported() && (app.pushOn
            ? <button type="button" className="btn wide" disabled={busy} onClick={turnOff}>Turn alerts off on this phone</button>
            : <button type="button" className="btn primary big" disabled={busy} onClick={turnOn}>Turn on alerts</button>)}
          {msg && <p className="fine" role="status">{msg}</p>}
        </section>

        <button type="button" className="briefcard" onClick={() => nav.push({ name: "brief" })}>
          <EdFace size={40} />
          <span><b>The Morning Lens</b><small>Ed's brief by email: three stories, told three ways.</small></span>
          <Icon name="chev" />
        </button>
      </div>
    </div>
  );
}

/** Sign-up for the email brief, with a preview built from the real edition. */
export function Brief() {
  const e = useEdition();
  const { app } = useLocal();
  const { session } = useAccount();
  const [email, setEmail] = useState(app.brief?.email || session?.user.email || "");
  const [freq, setFreq] = useState<"daily" | "weekly">(app.brief?.freq || "daily");
  const [state, setState] = useState<"idle" | "busy" | "done">(app.brief ? "done" : "idle");
  const [err, setErr] = useState("");
  const top = e.stories.slice(0, 3);
  const join = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setErr(""); setState("busy");
    try { await joinBrief(email, freq); setBrief({ email: email.trim().toLowerCase(), freq }); setState("done"); }
    catch (x) { setErr((x as Error).message); setState("idle"); }
  };
  return (
    <div className="scroll">
      <TopBar back="Following" />
      <div className="pad">
        <h1 className="hl">The Morning Lens</h1>
        <p className="dek">Three of the day's stories, each told three ways, from Ed's desk to your inbox. Two minutes to read.</p>
        <section className="mailprev" aria-label="What the email looks like">
          <div className="mail-from"><EdFace size={28} /><span>Ed at News Lens</span><span className="fine">{dayLabel(e.run.slice(0, 10), { day: "numeric", month: "short" })}</span></div>
          {top.map((s) => (
            <div key={s.sid} className="mail-story"><p className="t">{s.title}</p>{keyLine(s) && <p className="k">Where they split: {keyLine(s).replace(/\*\*/g, "")}</p>}</div>))}
          <p className="fine">+ today's game link</p>
        </section>
        {state === "done" ? (
          <Ed mood="ok"><p className="line1">You're on the list{app.brief ? ` as ${app.brief.email}` : ""}. The first brief goes out when the mailing starts; we'll never sell your address, and every email has an unsubscribe link.</p></Ed>
        ) : (
          <form className="form" onSubmit={join}>
            <div className="seg" role="group" aria-label="How often">
              <button type="button" aria-pressed={freq === "daily"} onClick={() => setFreq("daily")}>Every morning</button>
              <button type="button" aria-pressed={freq === "weekly"} onClick={() => setFreq("weekly")}>Sundays only</button>
            </div>
            <label htmlFor="bem">Email</label>
            <input id="bem" type="email" inputMode="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={(ev) => setEmail(ev.target.value)} />
            <button type="submit" className="btn primary big" disabled={state === "busy"}>{state === "busy" ? "Adding you…" : "Send me the brief"}</button>
            {err && <p className="err" role="alert">{err}</p>}
            <p className="fine center">Free. One tap to unsubscribe. We never sell your email.</p>
          </form>
        )}
        <a className="btn wide" href={`https://wa.me/?text=${encodeURIComponent(briefText(e, APP_URL))}`} target="_blank" rel="noopener"><Icon name="wa" size={18} /> Share today's brief on WhatsApp</a>
      </div>
    </div>
  );
}
