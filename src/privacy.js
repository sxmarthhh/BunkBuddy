import { anonymousFlat } from "./apartment.js";
// Alias labels use an opaque profile handle. They never use initials, email or Google IDs.
// All operations use the complete handle, never the shortened display label.
export const programs = [
  "CSE",
  "IT",
  "ECE",
  "EEE",
  "CCE",
  "Mech",
  "Civil",
  "Biotech",
  "Chemical",
  "Aero",
  "Data Science",
  "AI & ML",
];
const animals = ["Panda", "Fox", "Koala", "Bunny", "Cat", "Bear"];
export function aliasFor(id) {
  const demo = /^d\d{1,2}$/.test(id);
  const n = demo ? Number(id.slice(1)) : parseInt(id.slice(0, 2), 16);
  const code = demo
    ? String((n * 1139 + 4827) % 10000).padStart(4, "0")
    : id.slice(2, 7).toUpperCase();
  return animals[n % animals.length] + " #" + code;
}
export function profileView(p, connected) {
  const alias = aliasFor(p.id);
  if (connected)
    return { ...p, masked: false, alias, vacancy: Boolean(p.listing) };
  // Live data is already redacted by PostgreSQL. The demo applies the same allowlist.
  return {
    id: p.id,
    alias,
    ...(p.flat ? { flat: anonymousFlat(p.flat) } : {}),
    name: alias,
    masked: true,
    gender: p.gender,
    year: p.year,
    block: p.block,
    room: p.room,
    prefs: p.prefs,
    hard: p.hard,
    vacancy: Boolean(p.vacancy || p.listing),
    branch:
      programs.includes(p.branch) && p.shareBranch === true
        ? p.branch
        : undefined,
  };
}
export function privacyView(data) {
  if (!data?.people) return data;
  return {
    ...data,
    people: data.people.map((p) =>
      profileView(p, data.links[p.id] === "connected"),
    ),
  };
}
