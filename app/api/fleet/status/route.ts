// What the fleet already has from this phone, so a reinstalled app knows what to send.
import { db, deviceFrom, handle, json, preflight } from "@/lib/fleet/server";

export const OPTIONS = preflight;

export const GET = handle(async (req) => {
  const phone = await deviceFrom(req);
  const sql = db();
  const drives = await sql`select drive_id, (select count(*) from fleet_events e where e.drive_key = d.drive_key)::int as events, updated_at from fleet_drives d where device_id = ${phone} order by started_at`;
  const [fleet] = await sql`select (select count(*) from fleet_devices where not disabled)::int as phones, (select count(*) from fleet_drives)::int as drives, (select count(*) from fleet_events)::int as events, (select coalesce(sum(distance_km),0))::float as km from fleet_drives`;
  return json({ phone, drives, fleet });
});
