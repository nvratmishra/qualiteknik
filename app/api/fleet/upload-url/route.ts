// Where a phone puts one drive's ZIP: straight into storage (Canada), not through this server.
import { body, db, deviceFrom, handle, HttpError, json, preflight, store } from "@/lib/fleet/server";

export const OPTIONS = preflight;

export const POST = handle(async (req) => {
  const phone = await deviceFrom(req);
  const b = await body(req);
  const drive = typeof b.drive === "string" && /^DRV-\d{8}T\d{6}Z$/.test(b.drive) ? b.drive : null;
  if (!drive) throw new HttpError(400, "Which drive?");
  const stamp = new Date().toISOString().replace(/[^0-9TZ]/g, "");
  const path = `inbox/${phone}/${drive}-${stamp}.zip`;
  const { url, token } = await store().signedUpload(path);
  const [row] = await db()`insert into fleet_uploads (device_id, path) values (${phone}, ${path}) returning id`;
  return json({ upload: Number(row.id), path, url, token });
});
