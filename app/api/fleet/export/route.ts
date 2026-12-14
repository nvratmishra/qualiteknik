// The merged data from every phone, for a reviewer: a link to the records and a link per photo.
import { body, checkCode, handle, json, preflight } from "@/lib/fleet/server";
import { exportFleet } from "@/lib/fleet/merge";

export const OPTIONS = preflight;
export const maxDuration = 300;

export const POST = handle(async (req) => {
  const b = await body(req);
  checkCode(b.code, "FLEET_VIEW_CODE");
  return json(await exportFleet());
});
