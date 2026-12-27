// Indexes in the option arrays are part of the persisted profile format.
export const factors = [
  ["Sleep schedule", 15, ["Early bird", "Flexible", "Night owl"]],
  ["Cleanliness", 15, ["Relaxed", "Fairly tidy", "Very tidy"]],
  ["Smoking", 15, ["Non-smoker", "Smoker"], true],
  ["Study habits", 10, ["Solo study", "Flexible study", "Group study"]],
  ["Food", 10, ["Vegetarian", "Eggetarian", "Non-veg"], true],
  [
    "Monthly spending",
    10,
    ["Under ₹3k", "₹3k–5k", "₹5k–8k", "₹8k–12k", "₹12k+"],
  ],
  ["Social style", 10, ["Introvert", "Ambivert", "Extrovert"]],
  ["Noise", 5, ["Quiet", "Some music", "Lively"]],
  ["Guests", 5, ["No guests", "Occasional", "Frequent"]],
  ["Room cooling", 5, ["AC", "Non-AC"], true],
];
export const years = [
  "1st year",
  "2nd year",
  "3rd year",
  "4th year",
  "5th year",
  "Postgrad",
];
export const rooms = ["Double sharing", "Triple sharing", "Four sharing"];
export const genders = ["Man", "Woman", "Non-binary", "Undisclosed"];
export const blocks = Array.from({ length: 24 }, (_, i) => "Block " + (i + 1));
export const defaultProfile = {
  name: "",
  branch: "CSE",
  shareBranch: false,
  year: years[1],
  gender: genders[3],
  block: "Block 14",
  room: rooms[0],
  bio: "",
  photo: "",
  prefs: [2, 2, 0, 0, 0, 2, 1, 0, 1, 0],
  hard: [],
  visible: true,
  listing: "",
};
export const answer = (p, i) => factors[i][2][p.prefs[i]];
export function breakdown(a, b) {
  return factors.map(([label, weight, options, nominal], i) => {
    const diff = Math.abs(a.prefs[i] - b.prefs[i]);
    const fraction = nominal
      ? Number(diff === 0)
      : 1 - diff / (options.length - 1);
    return { label, weight, points: weight * fraction, match: !diff };
  });
}
export const score = (a, b) =>
  Math.round(breakdown(a, b).reduce((sum, x) => sum + x.points, 0));
export function eligible(a, b) {
  return [...a.hard, ...b.hard].every((i) => a.prefs[i] === b.prefs[i]);
}
export function groups(me, list, size) {
  // Keep the combinatorial search bounded for larger cohorts.
  const pool = list
    .filter((p) => eligible(me, p))
    .sort((a, b) => score(me, b) - score(me, a))
    .slice(0, 24);
  const result = [];
  function add(team, start, sum) {
    if (team.length === size) {
      result.push({ team, total: Math.round(sum / ((size * (size - 1)) / 2)) });
      return;
    }
    for (let i = start; i < pool.length; i++) {
      const p = pool[i];
      if (team.every((t) => eligible(t, p)))
        add(
          [...team, p],
          i + 1,
          sum + team.reduce((n, t) => n + score(t, p), 0),
        );
    }
  }
  add([me], 0, 0);
  return result.sort((a, b) => b.total - a.total).slice(0, 6);
}
