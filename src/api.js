import { privacyView } from "./privacy.js";
import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const db =
  import.meta.env.MODE !== "offline" && url && key
    ? createClient(url, key)
    : null;
export const emailEnabled = import.meta.env.VITE_EMAIL_AUTH === "true";

const bucket = () => db.storage.from("bunkbuddy-media");
async function call(portal, action, target = null, payload = null) {
  const { data, error } = await db.rpc("buddy_v4", {
    action,
    target,
    payload,
    portal,
  });
  if (error) throw error;
  return data;
}
async function storePhoto(portal, source) {
  if (!source?.startsWith("data:image/jpeg;base64,")) return source;
  const bytes = Uint8Array.from(atob(source.split(",")[1]), (x) =>
    x.charCodeAt(0),
  );
  const path = await call(portal, "reserve");
  const { error } = await bucket().upload(
    path,
    new Blob([bytes], { type: "image/jpeg" }),
    { cacheControl: "0", contentType: "image/jpeg" },
  );
  if (error) throw error;
  return path;
}
async function clean(paths) {
  if (!paths?.length) return;
  const { error } = await bucket().remove(paths);
  if (error) throw error;
}
async function saveProfile(portal, value) {
  // Never clear existing references until all replacement uploads have succeeded.
  await clean(await call(portal, "unused"));
  const body = { ...value, photo: await storePhoto(portal, value.photo) };
  if (value.gallery) {
    body.gallery = [];
    if (value.flat.status === "Have a flat")
      for (const src of value.gallery)
        body.gallery.push(await storePhoto(portal, src));
  }
  const retired = await call(portal, "profile", null, body);
  await clean(retired).catch(() => {}); // Retry any leftovers on the next edit.
  return true;
}
export async function privatePhoto(portal, path) {
  if (path.startsWith("legacy:")) return call(portal, "avatar", path.slice(7));
  const { data, error } = await bucket().download(path);
  if (error) throw error;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(new Blob([data], { type: "image/jpeg" }));
  });
}
export async function portalRpc(
  portal,
  type = "read",
  id = null,
  value = null,
  paged = false,
) {
  if (type === "read" || paged || type === "delete") {
    try {
      if (type === "profile") return await saveProfile(portal, value);
      if (type === "delete") await clean(await call(portal, "files"));
      const result = await call(portal, type, id, value);
      return type === "read" || type === "activity"
        ? privacyView(result)
        : result;
    } catch (e) {
      // Only negotiate older API versions on missing functions, never on auth failures.
      if (e.code !== "PGRST202" || paged || !["read", "delete"].includes(type))
        throw e;
    }
  }
  const args = { action: type, target: id, payload: value };
  let { data, error } = await db.rpc("buddy_v3", { ...args, portal });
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
