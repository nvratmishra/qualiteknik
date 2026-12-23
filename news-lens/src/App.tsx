import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cachedEdition, cachedLive, loadEdition, loadLive, loadMore, newsView } from "./data";
import { LAND } from "./land";
import { Navigator, type Entry, type Tab } from "./nav";
import { alertsMigrated, useLocal } from "./store";
import { archiveEdition, savePush, useAccount } from "./supa";
import type { Edition, Live, More } from "./types";
import { Ed, EditionCtx, FlagStyles, GameCtx, Globe, Icon, LandDefs, SheetHost, TipLayer, UpdatesCtx } from "./ui";
import Today from "./screens/Today";
import StoryScreen from "./screens/Story";
import RoundScreen from "./screens/Round";
import ResultScreen from "./screens/Result";
import Hub from "./screens/Hub";
import SignIn, { Verify } from "./screens/SignIn";
import Intro from "./screens/Intro";
import { Join, Leaderboard, Me } from "./screens/Account";
import Following, { Brief } from "./screens/Following";
import { Archive, Member, Mix, Paywall } from "./screens/Members";

const archive = new Map<string, Edition>();

/** Screens for a past edition (members' archive) get that edition, for the news and the game alike; everything
 *  else gets today's (the news from the latest update, the game from the morning edition). */
function WithEdition({ run, today, children }: { run?: string; today: Edition; children: ReactNode }) {
  const { stats } = useAccount();
  const past = !!run && run !== today.run;
  const [e, setE] = useState<Edition | null>(past ? archive.get(run as string) || null : null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!past || archive.has(run as string)) return;
    archiveEdition(run as string).then((x) => { if (x) { archive.set(run as string, x); setE(x); } else setErr("That edition isn't in the archive."); })
      .catch((x) => setErr((x as Error).message));
  }, [run, past, stats?.member]);
  if (!past) return <>{children}</>;
  const got = e || archive.get(run as string) || null;
  if (got) return <EditionCtx.Provider value={got}><GameCtx.Provider value={got}>{children}</GameCtx.Provider></EditionCtx.Provider>;
  return <div className="scroll"><div className="pad"><Ed><p className="line1">{err || "Fetching that edition from the archive…"}</p></Ed></div></div>;
}

function TabBar({ tab, visible, go }: { tab: Tab; visible: boolean; go: (t: Tab) => void }) {
  const items: [Tab, string, string, string][] = [
    ["today", "Today", "today", "Today's top stories, and how the world told them"],
    ["play", "Play", "play", "Spin the Globe: today's game, your streak and friends"],
    ["following", "Following", "following", "Places and topics you follow, and your alerts"],
    ["me", "Me", "me", "Your account, press passes and settings"]];
  return (
    <nav className={`tabbar${visible ? "" : " hidden"}`} aria-label="Main">
      {items.map(([t, label, icon, tip]) => (
        <button key={t} type="button" className={t === tab ? "on" : ""} aria-current={t === tab ? "page" : undefined} onClick={() => go(t)} data-tip={tip}>
          <Icon name={icon} size={24} /><span>{label}</span>
        </button>))}
    </nav>
  );
}

export default function App() {
  const [edition, setEdition] = useState<Edition | null>(() => cachedEdition());
  const [live, setLive] = useState<Live | null>(() => cachedLive());
  const [pending, setPending] = useState<Live | null>(null);
  const [more, setMore] = useState<More | null>(null);
  const [moreDone, setMoreDone] = useState(false);
  const moreBusy = useRef(false);
  const [offline, setOffline] = useState(false);
  const [err, setErr] = useState("");
  const { app } = useLocal();
  const liveRef = useRef(live);
  liveRef.current = live;

  useEffect(() => {
    let alive = true, hiddenAt = 0;
    const load = (showNow: boolean) => {
      loadEdition().then(({ edition: e, offline: off }) => {
        if (!alive) return;
        setEdition((old) => (old && old.run === e.run && old.exported === e.exported ? old : e));
        setOffline(off);
      }).catch((x) => { if (alive) setErr((x as Error).message); });
      // The news is regrouped every two hours. A newer update replaces the page at once when the reader has just
      // opened or come back to the app; while they are reading, it waits behind a "New stories" button.
      loadLive().then((l) => {
        if (!alive || !l) return;
        const cur = liveRef.current;
        if (cur && cur.update === l.update) { setPending(null); return; }
        if (!cur || showNow) { setLive(l); setPending(null); } else setPending(l);
      }).catch(() => undefined);
    };
    load(true);
    const onShow = () => {
      if (document.visibilityState === "hidden") { hiddenAt = Date.now(); return; }
      load(Date.now() - hiddenAt > 2 * 60 * 1000);
    };
    document.addEventListener("visibilitychange", onShow);
    const every = setInterval(() => { if (document.visibilityState === "visible") load(false); }, 10 * 60 * 1000);
    if (alertsMigrated && app.pushOn) void savePush().catch(() => undefined);   // the "Big updates" switch, once
    return () => { alive = false; clearInterval(every); document.removeEventListener("visibilitychange", onShow); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The endless list: more.json is fetched the first time the reader scrolls past the top stories, and again
  // when a newer update replaces the page.
  const wantMore = () => {
    if (moreBusy.current || (more && live && more.update === live.update)) return;
    moreBusy.current = true;
    setMoreDone(false);
    loadMore().then((m) => { setMore(m); setMoreDone(true); }).finally(() => { moreBusy.current = false; });
  };
  useEffect(() => { if (more && live && more.update !== live.update) { setMore(null); setMoreDone(false); } }, [live?.update]); // eslint-disable-line react-hooks/exhaustive-deps
  const news = useMemo(() => (edition ? newsView(edition, live, more) : null), [edition, live, more]);
  const updates = useMemo(() => ({
    pending, apply: () => { if (pending) { setLive(pending); setPending(null); } },
    more: more ? more.stories : null, moreDone, wantMore,
  }), [pending, more, moreDone, live]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (!edition || !news) return (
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
      case "story": return <WithEdition run={r.run} today={news}><StoryScreen sid={r.sid} /></WithEdition>;
      case "round": return <WithEdition run={r.run} today={news}><RoundScreen at={r.at} run={r.run} /></WithEdition>;
      case "result": return <WithEdition run={r.run} today={news}><ResultScreen run={r.run} /></WithEdition>;
      case "signin": return <SignIn why={r.why} />;
      case "intro": return <Intro />;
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
    <EditionCtx.Provider value={news}>
      <GameCtx.Provider value={edition}>
        <UpdatesCtx.Provider value={updates}>
          <LandDefs d={LAND} />
          <FlagStyles flags={news.flags} />
          {offline && <p className="offline" role="status">Offline: showing the edition saved on this phone.</p>}
          <SheetHost>
            <Navigator motion={app.motion} render={render} tabBar={(tab, visible, go) => <TabBar tab={tab} visible={visible} go={go} />} />
          </SheetHost>
          <TipLayer />
        </UpdatesCtx.Provider>
      </GameCtx.Provider>
    </EditionCtx.Provider>
  );
}
