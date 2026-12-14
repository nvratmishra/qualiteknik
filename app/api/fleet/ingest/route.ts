// After the upload: merge that drive into the fleet tables.
import { body, db, deviceFrom, handle, HttpError, json, preflight, store } from "@/lib/fleet/server";
import { mergeUpload } from "@/lib/fleet/merge";

export const OPTIONS = preflight;
export const maxDuration = 300;

export const POST = handle(async (req) => {
  const phone = await deviceFrom(req);
  const b = await body(req);
  const id = Number(b.upload);
  const [up] = await db()`select id, path, status from fleet_uploads where id = ${Number.isFinite(id) ? id : -1} and device_id = ${phone}`;
  if (!up) throw new HttpError(404, "Upload not found.");
  if (up.status === "merged") return json({ ok: true, already: true });
  try {
    const zip = await store().get(up.path);
    const counts = await mergeUpload(phone, Number(up.id), zip);
    await db()`update fleet_uploads set status = 'merged', counts = ${counts as never}::jsonb, merged_at = now() where id = ${up.id}`;
    return json({ ok: true, counts });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await db()`update fleet_uploads set status = 'failed', error = ${msg.slice(0, 500)} where id = ${up.id}`;
    throw new HttpError(422, `Could not merge: ${msg}`);
  }
});
