/**
 * News Lens: alerts for big updates (the laptop pipeline publishes /news/live.json every two hours, then calls
 * /api/lens/tick). Each update is handled once (lens_updates), so calling the route again does nothing.
 *
 * A phone gets an alert when a story about a place or topic it follows gets a big update (the pipeline decides what
 * counts as big: a new story with 8+ outlets, 6+ more outlets, or a rewritten comparison after new coverage), and:
 *   - the phone allows them (the "Big updates" switch; on unless switched off),
 *   - it is between 7 AM and 10 PM on the phone's own clock,
 *   - it has had fewer than two update alerts in the last 24 hours, and none about that story.
 */
import { db } from "@/lib/fleet/server";
import { fetchLive, localHour, sendAlert, setupPush, storyMatches, type Story } from "@/lib/lens/push";

const PER_DAY = 2;
const QUIET_FROM = 22, QUIET_UNTIL = 7;
const STALE_HOURS = 6;

export async function runTick(origin: string) {
  const live = await fetchLive(origin);
  if (!live) return { update: null, note: "The site has no live.json yet." };
  const sql = db();
  const big = live.stories.filter((s) => s.delta?.big).sort((a, b) => (a.rank || 99) - (b.rank || 99));
  const claimed = await sql`insert into lens_updates (update_id, updated, stories, big)
    values (${live.update}, ${live.updated}, ${live.stories.length}, ${big.length})
    on conflict (update_id) do nothing returning update_id`;
  const out = { update: live.update, big: big.length, already: claimed.length === 0, sent: 0, removed: 0, failed: 0, quiet: 0, capped: 0, push: "on" };
  if (out.already || !big.length) return out;
  if ((Date.now() - Date.parse(live.updated)) / 36e5 > STALE_HOURS) return { ...out, note: "Update too old for alerts." };
  if (!setupPush()) return { ...out, push: "off (no LENS_VAPID_PRIVATE_KEY)" };

  const subs = await sql`select p.endpoint, p.p256dh, p.auth, p.prefs, p.follows, p.tz,
      (select count(*)::int from lens_alerts a where a.endpoint = p.endpoint and a.kind = 'update' and a.sent_at > now() - interval '24 hours') as recent,
      coalesce((select array_agg(a.sid) from lens_alerts a where a.endpoint = p.endpoint and a.sent_at > now() - interval '24 hours'), '{}') as told
    from lens_push p where p.failures < 5 and cardinality(p.follows) > 0`;

  for (const s of subs) {
    const prefs = (s.prefs || {}) as { breaking?: boolean };
    if (prefs.breaking === false) continue;
    const hour = localHour(s.tz as string | null);
    if (hour >= QUIET_FROM || hour < QUIET_UNTIL) { out.quiet++; continue; }
    if (Number(s.recent) >= PER_DAY) { out.capped++; continue; }
    const told = new Set((s.told || []) as string[]);
    let hit: { story: Story; match: string } | null = null;
    for (const story of big) {
      if (told.has(story.sid)) continue;
      const m = storyMatches(story, (s.follows || []) as string[]);
      if (m) { hit = { story, match: m }; break; }
    }
    if (!hit) continue;
    const { story, match } = hit;
    const res = await sendAlert(s as never, {
      title: `${match}: ${story.delta?.reason || "big update"}`,
      body: story.title,
      url: `/lens#/story/${story.sid}`,
      tag: `upd-${story.sid}`,
    }, 4);
    if (res === "sent") {
      await sql`insert into lens_alerts (endpoint, sid, kind) values (${s.endpoint}, ${story.sid}, 'update')`;
      await sql`update lens_push set failures = 0 where endpoint = ${s.endpoint}`;
      out.sent++;
    } else if (res === "gone") {
      await sql`delete from lens_push where endpoint = ${s.endpoint}`;
      out.removed++;
    } else {
      await sql`update lens_push set failures = failures + 1 where endpoint = ${s.endpoint}`;
      out.failed++;
    }
  }
  await sql`update lens_updates set sent = ${out.sent} where update_id = ${live.update}`;
  return out;
}
