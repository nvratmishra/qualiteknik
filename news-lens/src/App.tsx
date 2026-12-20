import { useEffect, useState, type ReactNode } from "react";
import { cachedEdition, loadEdition } from "./data";
import { LAND } from "./land";
import { Navigator, type Entry, type Tab } from "./nav";
import { useLocal } from "./store";
import { archiveEdition, useAccount } from "./supa";
import type { Edition } from "./types";
import { Ed, EditionCtx, FlagStyles, Globe, Icon, LandDefs, SheetHost } from "./ui";
import Today from "./screens/Today";
import StoryScreen from "./screens/Story";
import RoundScreen from "./screens/Round";
import ResultScreen from "./screens/Result";
import Hub from "./screens/Hub";
import SignIn, { Verify } from "./screens/SignIn";
import { Join, Leaderboard, Me } from "./screens/Account";
import Following, { Brief } from "./screens/Following";
import { Archive, Member, Mix, Paywall } from "./screens/Members";

const archive = new Map<string, Edition>();

/** Screens for a past edition (members' archive) get that edition; everything else gets today's. */
function WithEdition({ run, today, children }: { run?: string; today: Edition; children: ReactNode }) {
  const { stats } = useAccount();
  const [e, setE] = useState<Edition | null>(run && run !== today.run ? archive.get(run) || null : today);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!run || run === today.run || archive.has(run)) return;
    archiveEdition(run).then((x) => { if (x) { archive.set(run, x); setE(x); } else setErr("That edition isn't in the archive."); })
      .catch((x) => setErr((x as Error).message));
  }, [run, today.run, stats?.member]);
  if (e) return <EditionCtx.Provider value={e}>{children}</EditionCtx.Provider>;
  return <div className="scroll"><div className="pad"><Ed><p className="line1">{err || "Fetching that edition from the archive…"}</p></Ed></div></div>;
}

function TabBar({ tab, visible, go }: { tab: Tab; visible: boolean; go: (t: Tab) => void }) {
  const items: [Tab, string, string][] = [["today", "Today", "today"], ["play", "Play", "play"], ["following", "Following", "following"], ["me", "Me", "me"]];
  return (
    <nav className={`tabbar${visible ? "" : " hidden"}`} aria-label="Main">
      {items.map(([t, label, icon]) => (
        <button key={t} type="button" className={t === tab ? "on" : ""} aria-current={t === tab ? "page" : undefined} onClick={() => go(t)}>
          <Icon name={icon} size={24} /><span>{label}</span>
        </button>))}
    </nav>
  );
}

export default function App() {
  const [edition, setEdition] = useState<Edition | null>(() => cachedEdition());
  const [offline, setOffline] = useState(false);
  const [err, setErr] = useState("");
  const { app } = useLocal();

  useEffect(() => {
    let alive = true;
    const load = () => loadEdition().then(({ edition: e, offline: off }) => {
      if (!alive) return;
      setEdition((old) => (old && old.run === e.run && old.exported === e.exported ? old : e));
      setOffline(off);
    }).catch((x) => { if (alive) setErr((x as Error).message); });
    void load();
    // Pick up a new edition when the app comes back to the front (it lands at 6:30 AM Pacific).
    const onShow = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { alive = false; document.removeEventListener("visibilitychange", onShow); };
  }, []);

  if (!edition) return (
    <div className="splash">
      <LandDefs d={LAND} />
      <Globe size={140} />
      <p className="brand">News <mark>Lens</mark></p>
      <p className="fine">{err ? `The edition didn't load: ${err} Check your connection and try again.` : "Fetching today's edition…"}</p>
      {err && <button type="button" className="btn primary" onClick={() => location.reload()}>Try again</button>}
    </div>
  );

  const render = (e: Entry): ReactNode => {
    const r = e.route;
    switch (r.name) {
      case "today": return <Today />;
      case "hub": return <Hub />;
      case "following": return <Following />;
      case "me": return <Me />;
      case "story": return <WithEdition run={r.run} today={edition}><StoryScreen sid={r.sid} /></WithEdition>;
      case "round": return <WithEdition run={r.run} today={edition}><RoundScreen at={r.at} run={r.run} /></WithEdition>;
      case "result": return <WithEdition run={r.run} today={edition}><ResultScreen run={r.run} /></WithEdition>;
      case "signin": return <SignIn why={r.why} />;
      case "verify": return <Verify token={r.token} />;
      case "leaderboard": return <Leaderboard />;
      case "join": return <Join code={r.code} />;
      case "brief": return <Brief />;
      case "paywall": return <Paywall />;
      case "member": return <Member />;
      case "archive": return <Archive />;
      case "mix": return <Mix />;
      default: return <Today />;
    }
  };

  return (
    <EditionCtx.Provider value={edition}>
      <LandDefs d={LAND} />
      <FlagStyles flags={edition.flags} />
      {offline && <p className="offline" role="status">Offline: showing the edition saved on this phone.</p>}
      <SheetHost>
        <Navigator motion={app.motion} render={render} tabBar={(tab, visible, go) => <TabBar tab={tab} visible={visible} go={go} />} />
      </SheetHost>
    </EditionCtx.Provider>
  );
}
