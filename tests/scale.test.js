import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { defaultProfile, score } from "../src/matching.js";
import { aliasFor } from "../src/privacy.js";
import { emptyFlat } from "../src/apartment.js";
const sql = (name) => readFileSync("supabase/" + name + ".sql", "utf8");
const id = (i) => "10000000-0000-4000-8000-" + String(i).padStart(12, "0");
const host = (i) => ({
  ...defaultProfile,
  name: "ConfidentialName " + i,
  block: "Block " + (1 + (i % 24)),
  prefs: [i % 3, ...defaultProfile.prefs.slice(1)],
});
const apt = (i) => {
  const { block, room, listing, ...base } = host(i);
  return {
    ...base,
    flat: {
      ...emptyFlat,
      rent: String(8000 + i),
      area: i % 2 ? "Park Road" : "Tiger Circle",
      building: "Secret",
      move: "2027-07-01",
    },
  };
};
test("2.1 upgrade and permissions", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(readFileSync("tests/load/bootstrap.sql", "utf8"));
  for (const x of ["setup", "gmail", "portals"]) await db.exec(sql(x));
  for (let i = 1; i <= 60; i++) {
    await db.query("insert into auth.users values ($1,$2,now(),null)", [
      id(i),
      "student" + i + "@gmail.com",
    ]);
    await db.query(
      "insert into buddy_private.profiles(id,info,apartment) values($1,$2,$3)",
      [id(i), JSON.stringify(host(i)), JSON.stringify(apt(i))],
    );
  }
  await db.exec(`insert into auth.identities select id,'google',jsonb_build_object('email',email,'email_verified',true) from auth.users;
 insert into public.buddy_signal(id) select id from auth.users;
 insert into buddy_private.members values('student1@gmail.com',true);`);
  const handles = (
    await db.query("select buddy_id from buddy_private.profiles order by id")
  ).rows.map((x) => x.buddy_id);
  const h = (i) => handles[i - 1];
  for (let k = 0; k < 2; k++) {
    const result = (await db.exec(sql("scale"))).at(-1).rows[0];
    assert.ok(
      result.scale_ready && result.old_api_locked && result.private_media,
    );
    assert.equal(+result.hostel_profiles, 60);
    assert.equal(+result.apartment_profiles, 60);
  }
  const as = async (i) =>
    db.query("select set_config('test.uid',$1,false)", [id(i)]);
  const call = async (
    i,
    a = "read",
    target = null,
    payload = null,
    mode = "apartment",
  ) => {
    await as(i);
    return (
      await db.query("select public.buddy_v4($1,$2,$3,$4) r", [
        a,
        target,
        payload === null ? null : JSON.stringify(payload),
        mode,
      ])
    ).rows[0].r;
  };
  const page = (o, mode) => call(1, "page", null, o, mode);
  await db.exec("set role anon");
  await assert.rejects(
    db.query("select public.buddy_v4()"),
    /permission denied/,
  );
  await db.exec("reset role;set role authenticated");
  await assert.rejects(
    db.query("select public.buddy_v3()"),
    /permission denied/,
  );
  await assert.rejects(
    db.query("select * from buddy_private.directory"),
    /permission denied/,
  );
  await t.test(
    "Global paging, aliases, filters, eligibility and determinism",
    async () => {
      const all = [];
      for (let offset = 0; offset < 60; offset += 20) {
        const data = await page({ offset });
        assert.equal(data.total, 59);
        assert.ok(data.people.length <= 20);
        all.push(...data.people);
      }
      assert.equal(new Set(all.map((x) => x.id)).size, 59);
      assert.ok(
        all.every(
          (x, i) =>
            x.points === score(apt(1), x) &&
            (!i || x.points <= all[i - 1].points),
        ),
      );
      assert.ok(
        !JSON.stringify(all).includes("Secret") &&
          !JSON.stringify(all).includes("ConfidentialName"),
      );
      assert.equal((await page({ q: aliasFor(h(3)) })).people[0].id, h(3));
      assert.equal((await page({ q: "Secret" })).total, 0);
      assert.equal((await page({ q: "ConfidentialName" })).total, 0);
      assert.equal(
        (await page({ filters: { high: 8010, area: "Tiger Circle" } })).total,
        5,
      );
      assert.equal((await page({ sort: "Lowest rent" })).people[0].id, h(2));
      assert.equal(
        (await page({ filters: { block: "Block 1" } }, "hostel")).total,
        2,
      );
      assert.equal((await page({ filters: { 0: 1 } })).total, 19);
      await call(1, "profile", null, { ...apt(1), hard: [0] });
      assert.equal((await page({})).total, 19);
      await call(1, "profile", null, apt(1));
      await call(3, "profile", null, { ...apt(3), hard: [0] });
      assert.equal((await page({})).total, 58);
      await call(3, "profile", null, apt(3));
    },
  );
  const upload = async (i, path) => {
    await as(i);
    return db.query(
      "insert into storage.objects(bucket_id,name,owner_id) values ('bunkbuddy-media',$1,auth.uid()::text)",
      [path],
    );
  };
  const canSee = async (i, path, op = "storage.object.get_authenticated") => {
    await as(i);
    await db.query("select set_config('test.op',$1,false)", [op]);
    return (
      (await db.query("select name from storage.objects where name=$1", [path]))
        .rows.length === 1
    );
  };
  const portrait = await call(2, "reserve"),
    room = await call(2, "reserve");
  await t.test(
    "Only the owner can upload and associate a reserved photo",
    async () => {
      await assert.rejects(upload(1, portrait), /row-level security/);
      await upload(2, portrait);
      await upload(2, room);
      await assert.rejects(
        call(1, "profile", null, { ...apt(1), photo: portrait }),
        /Photo is not available/,
      );
      await call(2, "profile", null, {
        ...apt(2),
        photo: portrait,
        gallery: [room],
      });
      assert.ok(await canSee(2, room));
      assert.equal((await call(2)).me.photo, portrait);
      assert.deepEqual(await call(2, "gallery"), [room]);
      assert.ok(!JSON.stringify(await page({})).includes(portrait));
      await assert.rejects(call(2, "delete"), /Remove uploaded photos/);
    },
  );
  await t.test(
    "Pending, cross-portal consent, chat updates, suspension and blocking",
    async () => {
      await call(1, "request", h(2), null, "hostel");
      await call(2, "accept", h(1));
      assert.ok(!(await canSee(1, room)));
      await assert.rejects(call(1, "gallery", h(2)), /Apartment connection/);
      await call(1, "disconnect", h(2));
      await call(1, "request", h(2));
      assert.ok(!(await canSee(1, portrait)));
      await assert.rejects(call(1, "thread", h(2)), /accepted connection/);
      await call(2, "accept", h(1));
      assert.ok(await canSee(1, room));
      assert.ok(!(await canSee(1, room, "storage.object.list")));
      assert.ok(!(await canSee(1, room, "storage.object.sign")));
      assert.ok(!(await canSee(3, room)));
      assert.deepEqual(await call(1, "gallery", h(2)), [room]);
      const before = await call(1);
      assert.equal(before.people[0].photo, portrait);
      assert.equal(before.people[0].flat.building, "Secret");
      await call(2, "message", h(1), "Test message");
      const delta = await call(1, "activity", null, {
        version: before.version,
      });
      assert.ok(
        delta.partial &&
          !delta.people &&
          delta.chats[h(2)][0].text === "Test message",
      );
      const msg = await call(1, "thread", h(2));
      assert.equal(msg.length, 1);
      assert.deepEqual(await call(1, "thread", h(2), { after: msg[0].id }), []);
      await call(1, "suspend", h(2));
      assert.ok(!(await canSee(1, room)));
      assert.ok(!(await call(2)).allowed);
      await call(1, "restore", h(2));
      assert.ok(await canSee(1, room));
      await call(2, "block", h(1));
      assert.ok(!(await canSee(1, room)));
      assert.ok(
        !(await call(1, "activity", null, { version: before.version })).partial,
      );
      await assert.rejects(call(1, "thread", h(2)), /accepted connection/);
      await assert.rejects(call(1, "gallery", h(2)), /Apartment connection/);
      assert.equal((await page({ q: aliasFor(h(2)) })).total, 0);
    },
  );
  await t.test(
    "Photo replacement retires the old object and keeps the other portal intact",
    async () => {
      const retired = await call(2, "profile", null, {
        ...apt(2),
        gallery: [],
        photo: portrait,
      });
      assert.deepEqual(retired, [room]);
      assert.deepEqual(await call(2, "gallery"), []);
      assert.equal((await call(2)).me.photo, portrait);
      assert.equal((await call(2, "read", null, null, "hostel")).me.photo, "");
      await as(2);
      await db.query("delete from storage.objects where name=$1", [room]);
      assert.deepEqual(await call(2, "files"), [portrait]);
      await db.query("delete from storage.objects where name=$1", [portrait]);
      await call(2, "delete");
      assert.equal((await page({ q: aliasFor(h(2)) })).total, 0);
    },
  );
  await t.test("Burst throttling is scoped by account and action", async () => {
    for (let i = 4; i < 16; i++) await call(3, "request", h(i));
    await assert.rejects(call(3, "request", h(16)), /Too many actions/);
    assert.ok(await call(4, "request", h(16)));
    assert.ok((await call(3)).allowed);
  });
});
