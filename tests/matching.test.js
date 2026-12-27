import test from "node:test";
import assert from "node:assert/strict";
import {
  factors,
  defaultProfile as p,
  score,
  eligible,
  groups,
} from "../src/matching.js";
const early = { ...p, prefs: [0, ...p.prefs.slice(1)] };
test("weights sum to 100 and schedule mismatch costs 15 points", () => {
  assert.equal(
    factors.reduce((s, f) => s + f[1], 0),
    100,
  );
  assert.equal(score(p, p), 100);
  assert.equal(score(p, early), 85);
  assert.equal(score(early, p), score(p, early));
});
test("deal breakers are reciprocal", () => {
  assert.equal(eligible({ ...p, hard: [0] }, early), false);
  assert.equal(eligible(early, { ...p, hard: [0] }), false);
});
test("groups evaluate all pairs even if the host is compatible with both", () => {
  const mid = { ...p, prefs: [1, ...p.prefs.slice(1)] };
  assert.equal(groups(p, [early, mid], 3).length, 1);
  assert.equal(groups(p, [early, { ...p, hard: [0] }], 3).length, 0);
});
