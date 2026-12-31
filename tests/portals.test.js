import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { defaultProfile } from "../src/matching.js";
import {
  emptyFlat,
  publicTextError,
  apartmentFilter,
} from "../src/apartment.js";
const sql = (name) => readFileSync("supabase/" + name + ".sql", "utf8");
const [a, b, c] = [1, 2, 3].map(
  (i) => "12340000-0000-4000-8000-00000000000" + i,
);
const host = (name) => ({
  ...defaultProfile,
  name,
  gender: "Man",
  listing: "Bunk detail",
  bio: "private biography",
});
const flat = {
  ...emptyFlat,
  area: "Eshwar Nagar",
  rent: "11500",
  move: "2027-08-01",
  building: "Private Towers",
  wants: "Quiet after ten, shares chores.",
};
const apt = (name) => {
  const { block, room, listing, ...profile } = host(name);
  return { ...profile, flat, prefs: [1, ...profile.prefs.slice(1)] };
};
const img = "data:image/jpeg;base64,/9j/QQ==";
test("Apartment filters and public text validation", () => {
  assert.equal(publicTextError(flat), "");
  for (const wants of [
    "me@test.com",
    "9 1-4 5",
    "www.x.com",
    "My name is Ryan",
  ])
    assert.ok(publicTextError({ ...flat, wants }));
  assert.ok(apartmentFilter(flat, "high", 11500));
  assert.equal(apartmentFilter(flat, "move", "2027-07-31"), false);
  assert.ok(
    apartmentFilter(
      { ...flat, status: "Looking together", budget: "10000", rent: "" },
      "low",
      9999,
    ),
  );
});
test("Portals preserve existing users, scope profiles and protect photos", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
 create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,banned_until timestamptz);
 create table auth.identities(user_id uuid references auth.users on delete cascade,provider text,identity_data jsonb);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid',true)::uuid$$;
 insert into auth.users values ('${a}','a@gmail.com',now(),null),('${b}','b@gmail.com',now(),null),('${c}','c@gmail.com',now(),null);
 insert into auth.identities select id,'google',jsonb_build_object('email',email,'email_verified',true) from auth.users;
 `);
  await db.exec(sql("setup"));
  await db.exec(sql("gmail"));
  await db.exec(
    "insert into buddy_private.members values ('a@gmail.com',true);set role authenticated",
  );
  let v3 = false;
  const call = async (
    user,
    portal,
    action = "read",
    target = null,
    value = null,
  ) => {
    await db.query("select set_config('test.uid',$1,false)", [user]);
    let params = [action, target, JSON.stringify(value)];
    if (v3) params.push(portal);
    return (
      await db.query(
        "select public." +
          (v3 ? "buddy_v3($1,$2,$3,$4)" : "buddy_v2($1,$2,$3)") +
          " as r",
        params,
      )
    ).rows[0].r;
  };
  const H = (u, ...args) => call(u, "hostel", ...args);
  const F = (u, ...args) => call(u, "apartment", ...args);
  await H(a, "profile", null, host("Alice"));
  await H(b, "profile", null, host("Bob"));
  const ab = (await H(a)).people[0].id,
    ba = (await H(b)).people[0].id;
  await H(a, "request", ab);
  await H(b, "accept", ba);
  await H(b, "message", ba, "old message");
  await db.exec("reset role");
  for (let i = 0; i < 2; i++) {
    const status = (await db.exec(sql("portals"))).at(-1).rows[0];
    assert.ok(status.old_api_locked && status.portals_ready);
    assert.equal(+status.hostel_profiles, 2);
  }
  await db.exec("set role anon");
  await assert.rejects(
    db.query("select public.buddy_v3()"),
    /permission denied/,
  );
  await db.exec("reset role; set role authenticated");
  await assert.rejects(H(a), /permission denied/);
  v3 = true;
  assert.ok((await H(a)).admin);
  assert.equal((await F(a)).seed.name, "Alice");
  assert.equal((await F(a)).me, null);
  await F(a, "profile", null, {
    ...apt("Alice flat"),
    gallery: [img, img, img],
  });
  await F(b, "profile", null, apt("Bob flat"));
  const prior = await F(b);
  assert.equal(prior.chats[ba][0].text, "old message");
  assert.equal(prior.people[0].name, "Alice");
  assert.equal(prior.people[0].portal, "hostel");
  await assert.rejects(F(b, "gallery", ba), /connection required/);
  assert.deepEqual(await F(a, "gallery"), [img, img, img]);
  await F(a, "profile", null, apt("Alice flat"));
  assert.equal((await F(a, "gallery")).length, 3);
  assert.equal((await H(a)).me.name, "Alice");
  assert.equal((await H(a)).me.prefs[0], 2);
  assert.equal((await F(a)).me.prefs[0], 1);
  for (const bad of [
    { wants: "Call 9988776655" },
    { wants: "abc@gmail.com" },
    { rent: "-200" },
    { extra: "hidden" },
    { area: "Room 400" },
    { move: "2027-02-31" },
  ])
    await assert.rejects(
      F(c, "profile", null, { ...apt("Cara"), flat: { ...flat, ...bad } }),
      /apartment fields/,
    );
  for (const gallery of [
    [img, img, img, img],
    ["https://example.com"],
    ["data:image/jpeg;base64,/9j/" + "a".repeat(120000)],
  ])
    await assert.rejects(
      F(c, "profile", null, { ...apt("Cara"), gallery }),
      /room photos/,
    );
  await F(c, "profile", null, apt("Cara"));
  assert.equal((await H(c)).me, null);
  assert.equal((await H(a)).people.length, 1);
  let all = await F(c);
  assert.equal(all.people.length, 2);
  assert.ok(
    all.people.every(
      (p) =>
        !p.block && !p.name && !p.flat.building && p.flat.wants === flat.wants,
    ),
  );
  assert.ok(!JSON.stringify(all).includes(img));
  await assert.rejects(F(c, "gallery", ba), /connection required/);
  await F(c, "save", ba, true);
  await F(c, "request", ba);
  await assert.rejects(F(c, "gallery", ba), /connection required/);
  const ac = Object.entries((await H(a)).links).find(
    ([_, r]) => r === "incoming",
  )[0];
  await H(a, "accept", ac);
  assert.equal(
    (await F(c)).people.find((p) => p.id === ba).flat.building,
    flat.building,
  );
  assert.equal((await F(c, "gallery", ba)).length, 3);
  await H(c, "profile", null, host("Cara"));
  assert.deepEqual((await H(c)).saved, []);
  assert.deepEqual((await F(c)).saved, [ba]);
  await H(c, "message", ba, "hello");
  assert.equal((await F(a)).chats[ac][0].text, "hello");
  await H(c, "block", ba);
  assert.equal((await H(a)).people.length, 1);
  await assert.rejects(F(c, "gallery", ba), /connection required/);
  await F(c, "unblock", ba);
  assert.deepEqual((await F(c)).saved, []);
  await F(a, "profile", null, { ...apt("Alice flat"), visible: false });
  assert.equal((await F(c)).people.length, 1);
  assert.equal((await H(c)).people.length, 2);
  await F(a, "profile", null, {
    ...apt("Alice flat"),
    flat: {
      ...flat,
      status: "Looking together",
      rent: "",
      budget: "16000",
      building: "",
    },
  });
  assert.deepEqual(await F(a, "gallery"), []);
  await F(a, "suspend", ac);
  assert.equal((await H(c)).allowed, false);
  await H(a, "restore", ac);
  assert.equal((await F(c)).allowed, true);
  await F(c, "delete");
  assert.equal((await H(a)).people.length, 1);
});
