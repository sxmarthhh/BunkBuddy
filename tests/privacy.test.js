import test from "node:test";
import assert from "node:assert/strict";
import { profileView } from "../src/privacy.js";
import { demoAction, startDemo, restoreDemo } from "../src/demo.js";
test("Before acceptance the UI drops identifiers, free text and unapproved branch codes", () => {
  const personal = {
    name: "Test Name",
    id: "d0",
    photo: "photo-data",
    portrait: 3,
    branch: "ECE",
    bio: "My Bio",
    email: "my@email.com",
    listing: "Room 123",
  };
  const masked = profileView(personal, false);
  assert.equal(masked.name, "Panda #4827");
  assert.equal(masked.vacancy, true);
  assert.equal(masked.branch, undefined);
  assert.equal(
    profileView({ ...personal, shareBranch: true, branch: "Real Name" }, false)
      .branch,
    undefined,
  );
  assert.equal(
    profileView({ ...personal, shareBranch: true }, false).branch,
    "ECE",
  );
  for (const k of ["email", "bio", "photo", "portrait", "listing"])
    assert.ok(!(k in masked));
});
test("Old demo snapshots are re-masked and disconnect immediately restores the alias", () => {
  const d = startDemo();
  d.people[12].name = "Neel Roy";
  const next = restoreDemo(d);
  assert.ok(!JSON.stringify(next).includes("Neel Roy"));
  const accepted = demoAction(next, "accept", "d12");
  assert.equal(accepted.people[12].name, "Neel Roy");
  const disconnected = demoAction(accepted, "disconnect", "d12");
  assert.deepEqual(disconnected.people[12], next.people[12]);
  assert.ok(!JSON.stringify(disconnected).includes("Neel Roy"));
});
