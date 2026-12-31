import { privacyView } from "./privacy.js";
import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const db =
  import.meta.env.MODE !== "offline" && url && key
    ? createClient(url, key)
    : null;
export const emailEnabled = import.meta.env.VITE_EMAIL_AUTH === "true";
export async function portalRpc(
  portal,
  type = "read",
  id = null,
  value = null,
) {
  const args = { action: type, target: id, payload: value };
  let { data, error } = await db.rpc("buddy_v3", { ...args, portal });
  // Support the existing Hostel deployment while the owner applies portals.sql.
  // Never retry permission errors or submit apartment data to the legacy API.
  if (error?.code === "PGRST202") {
    if (portal !== "hostel" || type === "gallery" || value?.flat)
      throw Error(
        "Apartment setup is still in progress. Try the demo or switch to Hostel for now.",
      );
    ({ data, error } = await db.rpc("buddy_v2", args));
  }
  if (error) throw error;
  return type === "read" ? privacyView(data) : data;
}
