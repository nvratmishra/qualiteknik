// A phone joins the fleet once with the enrolment code and gets its own code and secret.
import { body, checkCode, db, handle, json, newDevice, preflight } from "@/lib/fleet/server";

export const OPTIONS = preflight;

export const POST = handle(async (req) => {
  const b = await body(req);
  checkCode(b.code, "FLEET_ENROL_CODE");
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 60) : "";
  const d = newDevice();
  await db()`insert into fleet_devices (id, name, token_hash) values (${d.id}, ${name}, ${d.tokenHash})`;
  return json({ phone: d.id, token: d.token, name });
});
