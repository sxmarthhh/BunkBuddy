import { privacyView } from "./privacy.js";
import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const db =
  import.meta.env.MODE !== "offline" && url && key
    ? createClient(url, key)
    : null;
export const emailEnabled = import.meta.env.VITE_EMAIL_AUTH === "true";
export async function rpc(type = "read", id = null, value = null) {
  const { data, error } = await db.rpc("buddy_v2", {
    action: type,
    target: id,
    payload: value,
  });
  if (error) throw error;
  return type === "read" ? privacyView(data) : data;
}
