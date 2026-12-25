import { useEffect, useState } from "react";
import { addFriend, inviteLink, leaderboard, refreshStats, removeFriend, saveName, signOut, spendFreeze, useAccount, type Board } from "../supa";
import { localStreak, READ_GOAL, reading, setMotion, setTheme, useLocal, type Motion, type Theme } from "../store";
import { styleFor, useNav } from "../nav";
import { Ed, Icon, initials, shareOrCopy, TopBar, useEdition } from "../ui";

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
function thisWeek(): string[] {
  // Monday to Sunday of the current week, in the reader's own calendar.
  const d = new Date(), wd = (d.getDay() + 6) % 7;
  return [...Array(7)].map((_x, i) => {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - wd + i);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  });
}

/** The Me tab. */
export function Me() {
  const e = useEdition();
  const nav = useNav();
  const { app } = useLocal();
  const { session, profile, stats } = useAccount();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { void refreshStats(); }, [session]);

  const week = thisWeek(), today = week[(new Date().getDay() + 6) % 7];
  const played = new Set(stats?.week || []);
  const localPlayed = new Set(Object.values(app.finished || {}));
  const streak = stats ? stats.streak : localStreak(e.run);
  const pctRight = stats && stats.rounds ? Math.round((100 * stats.right) / stats.rounds) : null;
  const yesterday = week[Math.max(0, week.indexOf(today) - 1)];
  const canFreeze = !!stats?.member && stats.freezes_left > 0 && stats.streak === 0 && stats.best > 0;
  const rd = reading(app.readDays);

  return (
    <div className="scroll">
      <header className="mast"><p className="brand">Me</p></header>
      <div className="pad">
        {session ? (
          <div className="me-head">
            <span className="av big">{initials(profile?.display_name || "", session.user.email)}</span>
            {editing ? (
              <form className="namefix" onSubmit={async (ev) => { ev.preventDefault(); try { await saveName(name); setEditing(false); } catch { setMsg("Couldn't save that name."); } }}>
                <label className="sr" htmlFor="nm">Your name, as friends see it</label>
                <input id="nm" autoFocus maxLength={40} value={name} onChange={(ev) => setName(ev.target.value)} placeholder="Your name" />
                <button type="submit" className="btn small primary">Save</button>
              </form>
            ) : (
              <div><p className="nm">{profile?.display_name || "Add your name"}</p><p className="fine">{session.user.email}</p>
                <button type="button" className="linkish" onClick={() => { setName(profile?.display_name || ""); setEditing(true); }}>Change how friends see you</button></div>
            )}
          </div>
        ) : (
          <button type="button" className="nudge strong" onClick={() => nav.push({ name: "signin", why: "streak" })}>
            <b>Sign up or sign in to keep your streak on any phone or computer.</b> One email, no password. <Icon name="chev" size={16} />
          </button>
        )}
        {msg && <p className="err">{msg}</p>}

        <section className="streak-card big">
          <div className="streak-num"><Icon name="flame" size={30} /><b>{streak}</b><span>{streak === 1 ? "edition" : "editions"} in a row</span>{stats && <small>Best: {stats.best}</small>}</div>
          <div className="weekdots" aria-label="Days you played this week">
            {week.map((d, i) => {
              const on = played.has(d) || localPlayed.has(d);
              return <span key={d} className={`wd${on ? " on" : ""}${d === today ? " today" : ""}`}><i>{on && <Icon name="check" size={14} />}</i><small>{WEEK[i]}</small></span>;
            })}
          </div>
          {canFreeze && (
            <button type="button" className="btn small" onClick={() => spendFreeze(yesterday).catch((x) => setMsg((x as Error).message))}>
              <Icon name="snow" size={16} /> Use a streak freeze for yesterday ({stats!.freezes_left} left)
            </button>)}
        </section>

        <section className="streak-card big readstreak" aria-label="Reading streak">
          <div className="streak-num"><Icon name="book" size={30} /><b>{rd.streak}</b><span>{rd.streak === 1 ? "day" : "days"} of reading in a row</span>{rd.best > 0 && <small>Best: {rd.best}</small>}</div>
          <p className="fine">{rd.done
            ? `Today counts: you've opened ${rd.today} stories.`
            : `Today: ${rd.today} of ${READ_GOAL} stories.`} A day counts when you open {READ_GOAL} different stories{session ? " on this phone" : ""}.</p>
          <div className="weekdots" aria-label="Days you read 3 stories this week">
            {week.map((d, i) => {
              const n = (app.readDays[d] || []).length, on = n >= READ_GOAL;
              return <span key={d} className={`wd${on ? " on" : n ? " part" : ""}${d === today ? " today" : ""}`}><i>{on ? <Icon name="check" size={14} /> : n ? n : null}</i><small>{WEEK[i]}</small></span>;
            })}
          </div>
        </section>

        {stats && (
          <div className="stats3">
            <div><b>{stats.games}</b><small>Games</small></div>
            <div><b>{pctRight === null ? "–" : pctRight + "%"}</b><small>Right</small></div>
            <div><b>{stats.points}</b><small>Points</small></div>
          </div>)}

        <nav className="rows" aria-label="More">
          <button type="button" className="rowlink" onClick={() => nav.push(session ? { name: "leaderboard" } : { name: "signin", why: "friends" })}><span><b>Friends leaderboard</b><small>Who read the world best this week</small></span><Icon name="chev" /></button>
          <button type="button" className="rowlink" onClick={() => nav.push({ name: "mix" })}><span><b>My reading mix</b><small>Whose press you've been reading</small></span><Icon name="chev" /></button>
          <button type="button" className="rowlink" onClick={() => nav.push(stats?.member ? { name: "member" } : { name: "paywall" })}><span><b>{stats?.member ? "Member desk" : "Become a member"}</b><small>{stats?.member ? "Archive, streak freezes, weekly report" : "Archive, streak freezes, weekly blind-spot report"}</small></span><Icon name="chev" /></button>
        </nav>

        <section className="card settings">
          <p className="label">Light or dark</p>
          <div className="seg" role="group" aria-label="Theme">
            {(["system", "light", "dark"] as Theme[]).map((th) => (
              <button key={th} type="button" aria-pressed={(app.theme || "system") === th} onClick={() => setTheme(th)}>{th === "system" ? "Match my phone" : th === "light" ? "Light" : "Dark"}</button>))}
          </div>
          <p className="fine">{(app.theme || "system") === "system" ? "Follows your phone's setting, and switches when your phone does." : app.theme === "dark" ? "Dark, whatever your phone is set to." : "Light, whatever your phone is set to."}</p>
        </section>

        <section className="card settings">
          <p className="label">How screens move</p>
          <div className="seg" role="group" aria-label="Screen motion">
            {(["auto", "ios", "material"] as Motion[]).map((m) => (
              <button key={m} type="button" aria-pressed={app.motion === m} onClick={() => setMotion(m)}>{m === "auto" ? "Match my phone" : m === "ios" ? "iPhone" : "Android"}</button>))}
          </div>
          <p className="fine">Now: {styleFor(app.motion) === "ios" ? "iPhone style: screens slide in from the right, sheets rise from the bottom." : "Android style: a short slide with a fade."} If your phone is set to reduce motion, screens change without moving.</p>
        </section>

        {session && <button type="button" className="btn wide" onClick={() => signOut()}>Sign out</button>}
        <p className="fine center">News Lens is made by Qualiteknik in British Columbia. <a href="/privacy">Privacy</a></p>
      </div>
    </div>
  );
}

/** You and your friends, this week. */
export function Leaderboard() {
  const nav = useNav();
  const { session, profile } = useAccount();
  const [rows, setRows] = useState<Board[] | null>(null);
  const [note, setNote] = useState("");
  const load = () => leaderboard().then(setRows).catch(() => setRows([]));
  useEffect(() => { if (session) void load(); }, [session]);

  if (!session) return (
    <div className="scroll"><TopBar /><div className="pad"><Ed><p className="line1">Sign in first. I don't keep scores for strangers.</p></Ed>
      <button type="button" className="btn primary big" onClick={() => nav.push({ name: "signin", why: "friends" })}>Sign in</button></div></div>);

  const invite = async () => {
    if (!profile) return;
    const r = await shareOrCopy("Play Spin the Globe with me on News Lens: guess which country wrote the headline.", inviteLink(profile.invite_code));
    setNote(r === "copied" ? "Invite link copied. Paste it to a friend." : r === "failed" ? "" : "");
  };
  return (
    <div className="scroll">
      <TopBar title="This week" right={<span className="fine">Resets Monday</span>} />
      <div className="pad">
        <h1 className="hl">Friends leaderboard</h1>
        <p className="fine">Points from games finished since Monday, Pacific time.</p>
        {rows === null ? <p className="fine">Loading…</p> : (
          <ol className="board">
            {rows.map((b, i) => (
              <li key={b.user_id} className={b.is_me ? "me" : ""}>
                <span className="rank">{i + 1}</span><span className="av">{initials(b.is_me ? profile?.display_name || "You" : b.display_name)}</span>
                <span className="nm">{b.is_me ? "You" : b.display_name}<small>{b.week_games} {b.week_games === 1 ? "game" : "games"} · {b.streak}-edition streak</small></span>
                <span className="pt"><b>{b.week_points}</b></span>
                {!b.is_me && <button type="button" className="linkish small" aria-label={`Remove ${b.display_name}`} onClick={() => removeFriend(b.user_id).then(load)}>Remove</button>}
              </li>))}
          </ol>)}
        {rows && rows.length <= 1 && <Ed><p className="line1">Just you so far. Send your link: whoever opens it and signs in joins your board, and you join theirs.</p></Ed>}
        <button type="button" className="btn primary big" onClick={invite}><Icon name="share" size={18} /> Invite friends</button>
        <p className="fine center" aria-live="polite">{note}</p>
      </div>
    </div>
  );
}

/** Opened from a friend's invite link. */
export function Join({ code }: { code: string }) {
  const nav = useNav();
  const { session, ready } = useAccount();
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!session || state !== "idle") return;
    setState("busy");
    addFriend(code).then((n) => { setMsg(`You and ${n} are now on each other's leaderboard.`); setState("done"); })
      .catch((x) => { setMsg((x as Error).message); setState("error"); });
  }, [session, code, state]);
  return (
    <div className="scroll">
      <TopBar close />
      <div className="pad">
        <h1 className="hl">{state === "done" ? "You're in" : "A friend invited you"}</h1>
        <Ed mood={state === "done" ? "ok" : ""}><p className="line1">{msg || "Every morning, five real headlines with the source hidden. You guess the country. Your friend wants to see if you can beat them."}</p></Ed>
        {ready && !session && <button type="button" className="btn primary big" onClick={() => nav.push({ name: "signin", why: "join" })}>Sign in to accept</button>}
        {state === "done" && <button type="button" className="btn primary big" onClick={() => nav.replace({ name: "leaderboard" })}>See the leaderboard</button>}
        <button type="button" className="btn wide" onClick={() => nav.replace({ name: "round" })}>Play today's game</button>
      </div>
    </div>
  );
}
