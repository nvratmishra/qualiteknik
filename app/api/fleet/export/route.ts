// The merged data from every phone, for a reviewer: links to app backups (parts) to Import.
import { body, checkCode, handle, json, preflight, store } from "@/lib/fleet/server";
import { exportFleet } from "@/lib/fleet/merge";

export const OPTIONS = preflight;
export const maxDuration = 300;

export const POST = handle(async (req) => {
  const b = await body(req);
  checkCode(b.code, "FLEET_VIEW_CODE");
  const { paths, totals } = await exportFleet({ withTraces: b.traces === true });
  const st = store();
  const parts = await Promise.all(paths.map(async (p) => ({ name: p.split("/").pop(), url: await st.signedDownload(p, 3600) })));
  return json({ parts, totals });
});
