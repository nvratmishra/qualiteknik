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
 * Everything merged, for a reviewer: the records of every drive and event as
 * one app backup (backup/backup.json in a small ZIP, written to storage), and
 * a signed link for each photo, which the reviewer's browser fetches straight
 * from storage. Photos and traces never pass through this function, so it
 * stays quick however large the fleet grows.
 */
export async function exportFleet() {
  const sql = db();
  const st = store();
  const stamp = new Date().toISOString().replace(/[^0-9TZ]/g, "");
  const drives = await sql`select drive_key, device_id, drive_id, record from fleet_drives order by started_at nulls last, drive_key`;
  const events = await sql`select drive_key, event_id, local_id, local_linked_id, label, labelled_at, record, photo_path from fleet_events order by t`;
  const byDrive = new Map<string, typeof events>();
  for (const e of events) {
    const k = e.drive_key as string;
    if (!byDrive.has(k)) byDrive.set(k, [] as unknown as typeof events);
    (byDrive.get(k) as unknown as unknown[]).push(e);
  }
  let nextId = 1;
  const tracks: Backup["tracks"] = [];
  const out: Backup["events"] = [];
  const photos: Record<string, Rec> = {};
  const photoPaths: { event: string; path: string }[] = [];
  const phones = new Set<string>();
  let labels = 0;
  for (const d of drives) {
    const trackId = nextId++;
    const driveIdOut = `${d.drive_id}-${d.device_id}`;
    tracks.push({ drive_id: driveIdOut, record: { ...(d.record as Rec), id: trackId, extId: driveIdOut } });
    phones.add(d.device_id);
    const evs = byDrive.get(d.drive_key) ?? [];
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
      if (!e.photo_path) rec.photoId = null;
      out.push({ event_id: eventIdOut, record: rec });
      if (e.label) labels += 1;
      if (e.photo_path) {
        photos[eventIdOut] = { eventId: rec.id, t: rec.t, source: "fleet" };
        photoPaths.push({ event: eventIdOut, path: e.photo_path });
      }
    }
  }
  const body: Backup = { format: "qualiteknik-pothole-backup", version: 1, tracks, events: out, photos };
  const zip = zipSync({
    "backup/backup.json": [strToU8(JSON.stringify(body)), { level: 6 }],
    "README.txt": strToU8("Qualiteknik Pothole Detector - fleet data (merged from every phone). Photos are fetched separately.\r\n"),
  });
  const path = `exports/fleet-${stamp}.zip`;
  await st.put(path, zip, "application/zip");
  const urls = await st.signedDownloads(photoPaths.map((p) => p.path), 3600);
  return {
    records: await st.signedDownload(path, 3600),
    photos: photoPaths.map((p, i) => ({ event: p.event, url: urls[i] })).filter((p) => p.url),
    totals: { phones: phones.size, drives: tracks.length, events: out.length, photos: photoPaths.length, labels },
  };
}
