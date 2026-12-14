/**
 * Merging phones' data, and handing the merged data back out.
 *
 * In: each phone sends one ZIP per drive in the app's backup format
 * (backup/backup.json, backup/drives/DRV-….bin, photos/events/EVT-….jpg).
 * A drive or event is keyed by phone code + its id, so two phones never
 * clash and sending the same drive again just updates it. A label is kept
 * from whoever set it last.
 *
 * Out: the merged data as the same backup format, in parts small enough for
 * storage, with each phone's code added to the ids (DRV-…-P7K2QX,
 * EVT-…-P7K2QX). The app's Import reads them as it reads any export.
 */
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { db, store } from "./server";

type Rec = Record<string, unknown> & { id?: number; trackId?: number; linkedId?: number | null };
type Backup = {
  format: string;
  version: number;
  tracks: { drive_id: string; record: Rec }[];
  events: { event_id: string; record: Rec }[];
  photos?: Record<string, Rec>;
};

const ms = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? new Date(v) : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const DRV = /^DRV-\d{8}T\d{6}Z$/;
const EVT = /^EVT-\d{8}T\d{6}Z-\d+$/;

export async function mergeUpload(deviceId: string, uploadId: number, zip: Uint8Array) {
  const files = unzipSync(zip);
  const raw = files["backup/backup.json"];
  if (!raw) throw new Error("No backup inside. Update the app, then send again.");
  const bk = JSON.parse(strFromU8(raw)) as Backup;
  if (bk.format !== "qualiteknik-pothole-backup") throw new Error("Not a pothole app backup.");
  const sql = db();
  const st = store();
  const counts = { drives: 0, events: 0, photos: 0, traces: 0, labels: 0 };

  // Drives
  const driveKeyOfLocal = new Map<number, string>();
  for (const { drive_id, record } of bk.tracks) {
    if (!DRV.test(drive_id)) continue;
    const key = `${deviceId}/${drive_id}`;
    let trace: string | null = null;
    const bin = files[`backup/drives/${drive_id}.bin`];
    if (bin) {
      trace = `traces/${deviceId}/${drive_id}.bin`;
      await st.put(trace, bin, "application/octet-stream");
      counts.traces += 1;
    }
    const distanceM = num(record.distanceM);
    await sql`
      insert into fleet_drives (drive_key, device_id, drive_id, local_id, started_at, ended_at, distance_km, record, trace_path, upload_id)
      values (${key}, ${deviceId}, ${drive_id}, ${num(record.id)}, ${ms(record.startedAt ?? record.timestamp)}, ${ms(record.endedAt)},
              ${distanceM === null ? null : distanceM / 1000}, ${record as never}::jsonb, ${trace}, ${uploadId})
      on conflict (drive_key) do update set
        local_id = excluded.local_id, ended_at = excluded.ended_at, distance_km = excluded.distance_km,
        record = excluded.record, trace_path = coalesce(excluded.trace_path, fleet_drives.trace_path),
        upload_id = excluded.upload_id, updated_at = now()`;
    if (typeof record.id === "number") driveKeyOfLocal.set(record.id, key);
    counts.drives += 1;
  }
  // Events whose drive was sent in an earlier file.
  const missing = [...new Set(bk.events.map((e) => e.record.trackId).filter((t): t is number => typeof t === "number" && !driveKeyOfLocal.has(t)))];
  if (missing.length) {
    const rows = await sql`select local_id, drive_key from fleet_drives where device_id = ${deviceId} and local_id in ${sql(missing)}`;
    for (const r of rows) driveKeyOfLocal.set(Number(r.local_id), r.drive_key);
  }

  // Events
  const rows: Record<string, unknown>[] = [];
  for (const { event_id, record } of bk.events) {
    if (!EVT.test(event_id)) continue;
    const driveKey = typeof record.trackId === "number" ? driveKeyOfLocal.get(record.trackId) : undefined;
    if (!driveKey) continue;
    const key = `${deviceId}/${event_id}`;
    let photo: string | null = null;
    const jpg = files[`photos/events/${event_id}.jpg`];
    if (jpg) {
      photo = `photos/${deviceId}/${event_id}.jpg`;
      await st.put(photo, jpg, "image/jpeg");
      counts.photos += 1;
    }
    const f = (record.features ?? {}) as Record<string, unknown>;
    const auto = (record.auto ?? null) as Record<string, unknown> | null;
    const label = typeof record.label === "string" && record.label ? record.label : null;
    if (label) counts.labels += 1;
    rows.push({
      event_key: key,
      device_id: deviceId,
      drive_key: driveKey,
      event_id,
      local_id: num(record.id),
      local_linked_id: num(record.linkedId),
      t: ms(record.t),
      lat: num(record.lat),
      lon: num(record.lon),
      source: record.source === "camera" ? "camera" : "sensor",
      severity: null,
      jolt_g: num(f.p2pG),
      speed_kmh: num(f.speedKmh),
      label,
      labelled_at: label ? ms(record.labelledAt) ?? new Date() : null,
      suggested: typeof auto?.cls === "string" ? auto.cls : null,
      record,
      photo_path: photo,
      upload_id: uploadId,
    });
  }
  for (let i = 0; i < rows.length; i += 200) {
    const part = rows.slice(i, i + 200);
    await sql`
      insert into fleet_events ${sql(part)}
      on conflict (event_key) do update set
        drive_key = excluded.drive_key, local_id = excluded.local_id, local_linked_id = excluded.local_linked_id,
        t = excluded.t, lat = excluded.lat, lon = excluded.lon, source = excluded.source,
        jolt_g = excluded.jolt_g, speed_kmh = excluded.speed_kmh, suggested = excluded.suggested,
        record = excluded.record,
        -- the newest label wins, from the phone or from a reviewer
        label = case when excluded.labelled_at is not null and (fleet_events.labelled_at is null or excluded.labelled_at > fleet_events.labelled_at)
                     then excluded.label else fleet_events.label end,
        labelled_at = greatest(excluded.labelled_at, fleet_events.labelled_at),
        photo_path = coalesce(excluded.photo_path, fleet_events.photo_path),
        upload_id = excluded.upload_id, updated_at = now()`;
  }
  counts.events = rows.length;
  return counts;
}

/**
 * Everything merged, as app backups in parts of about maxBytes each, written
 * to storage under exports/. Returns their storage paths.
 * withTraces adds the raw drive traces (large; not needed to review).
 */
export async function exportFleet({ withTraces = false, maxBytes = 35_000_000 } = {}) {
  const sql = db();
  const st = store();
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const drives = await sql`select drive_key, device_id, drive_id, record, trace_path from fleet_drives order by started_at nulls last, drive_key`;
  const paths: string[] = [];
  let nextId = 1;
  let part: { tracks: Backup["tracks"]; events: Backup["events"]; photos: Record<string, Rec>; files: Record<string, Uint8Array>; bytes: number } | null = null;
  const totals = { drives: 0, events: 0, photos: 0, labels: 0, phones: new Set<string>() };

  const flush = async () => {
    if (!part || !part.tracks.length) return;
    const body: Backup = { format: "qualiteknik-pothole-backup", version: 1, tracks: part.tracks, events: part.events, photos: part.photos };
    const files: Record<string, Uint8Array | [Uint8Array, { level: 0 | 6 }]> = { "backup/backup.json": [strToU8(JSON.stringify(body)), { level: 6 }] };
    for (const [k, v] of Object.entries(part.files)) files[k] = k.endsWith(".jpg") ? [v, { level: 0 }] : [v, { level: 6 }];
    files["README.txt"] = strToU8(
      "Qualiteknik Pothole Detector - fleet data (merged from every phone).\r\n" +
        "Open the app at qualiteknik.site/pothole?fleet and use Data > Import to load it.\r\n" +
        "Ids end with the phone's code, e.g. EVT-20261212T031734Z-5-P7K2QX.\r\n",
    );
    const zip = zipSync(files);
    const path = `exports/fleet-${stamp}-part${paths.length + 1}.zip`;
    await st.put(path, zip, "application/zip");
    paths.push(path);
    part = null;
  };

  for (const d of drives) {
    if (!part) part = { tracks: [], events: [], photos: {}, files: {}, bytes: 0 };
    const trackId = nextId++;
    const driveIdOut = `${d.drive_id}-${d.device_id}`;
    part.tracks.push({ drive_id: driveIdOut, record: { ...(d.record as Rec), id: trackId, extId: driveIdOut } });
    totals.drives += 1;
    totals.phones.add(d.device_id);
    if (withTraces && d.trace_path) {
      try {
        const bin = await st.get(d.trace_path);
        part.files[`backup/drives/${driveIdOut}.bin`] = bin;
        part.bytes += bin.length / 2;
      } catch { /* trace missing: skip */ }
    }
    const evs = await sql`select event_id, local_id, local_linked_id, label, labelled_at, record, photo_path from fleet_events where drive_key = ${d.drive_key} order by t`;
    const idOf = new Map<number, number>();
    for (const e of evs) idOf.set(Number(e.local_id), nextId++);
    for (const e of evs) {
      const eventIdOut = `${e.event_id}-${d.device_id}`;
      const rec: Rec = { ...(e.record as Rec) };
      rec.id = idOf.get(Number(e.local_id));
      rec.trackId = trackId;
      rec.linkedId = e.local_linked_id != null ? idOf.get(Number(e.local_linked_id)) ?? null : null;
      rec.extId = eventIdOut;
      rec.label = e.label ?? null;
      rec.labelledAt = e.labelled_at ? new Date(e.labelled_at).getTime() : null;
      rec.fleet = { phone: d.device_id };
      part.events.push({ event_id: eventIdOut, record: rec });
      totals.events += 1;
      if (e.label) totals.labels += 1;
      if (e.photo_path) {
        try {
          const jpg = await st.get(e.photo_path);
          part.files[`photos/events/${eventIdOut}.jpg`] = jpg;
          part.photos[eventIdOut] = { eventId: rec.id, t: rec.t, source: "fleet" };
          part.bytes += jpg.length;
          totals.photos += 1;
        } catch { /* photo missing: skip */ }
      }
      part.bytes += 4000;
    }
    if (part.bytes >= maxBytes) await flush();
  }
  await flush();
  return { paths, totals: { ...totals, phones: totals.phones.size } };
}
