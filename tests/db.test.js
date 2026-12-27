import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { defaultProfile } from "../src/matching.js";

test("PostgreSQL campus approval, consent, privacy and moderation", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const [a, b, c] = [1, 2, 3].map(
    (n) => "00000000-0000-4000-8000-00000000000" + n,
  );
  await db.exec(`
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid',true)::uuid$$;
insert into auth.users values ('${a}','a@example.org',now(),null),('${b}','b@example.org',now(),null),('${c}','c@example.org',now(),null);`);
  await db.exec(readFileSync("supabase/setup.sql", "utf8"));
  await db.exec(
    "insert into buddy_private.members values ('a@example.org',true),('b@example.org',false);set role anon",
  );
  await assert.rejects(db.query("select public.buddy()"), /permission denied/);
  await db.exec("reset role; set role authenticated");
  async function call(uid, action = "read", target = null, payload = null) {
    await db.query("select set_config('test.uid',$1,false)", [uid]);
    return (
      await db.query("select public.buddy($1,$2,$3) result", [
        action,
        target,
        JSON.stringify(payload),
      ])
    ).rows[0].result;
  }
  const p = { ...defaultProfile, name: "A" };
  await t.test(
    "unapproved and anonymous users cannot access profiles",
    async () => {
      assert.equal((await call(c)).allowed, false);
      await assert.rejects(call(c, "profile", null, p), /approval/);
      await assert.rejects(
        db.query("select * from buddy_private.profiles"),
        /permission denied/,
      );
    },
  );
  await t.test(
    "profile validation, actor identity and signal isolation",
    async () => {
      await assert.rejects(
        call(a, "profile", null, { ...p, prefs: [0] }),
        /profile fields/,
      );
      await assert.rejects(
        call(a, "profile", null, { ...p, photo: "invalid" }),
        /profile fields/,
      );
      await call(a, "profile", null, { ...p, id: b });
      await call(b, "profile", null, { ...p, name: "B" });
      assert.equal((await call(a)).me.id, a);
      assert.equal((await call(a)).people.length, 1);
      assert.deepEqual(
        (await db.query("select id from public.buddy_signal")).rows,
        [{ id: a }],
      );
    },
  );
  await t.test(
    "hard preferences and privacy enforced on requests",
    async () => {
      await call(b, "profile", null, { ...p, visible: false });
      assert.equal((await call(a)).people.length, 0);
      await assert.rejects(call(a, "request", b), /unavailable/);
      await call(b, "profile", null, {
        ...p,
        prefs: [0, ...p.prefs.slice(1)],
        hard: [0],
      });
      await assert.rejects(call(a, "request", b), /Required preferences/);
      await call(b, "profile", null, { ...p, name: "B" });
    },
  );
  await t.test("chat requires acceptance by recipient", async () => {
    await call(a, "save", b, true);
    assert.deepEqual((await call(a)).saved, [b]);
    await call(a, "request", b);
    await assert.rejects(call(a, "accept", b), /incoming/);
    await assert.rejects(call(a, "message", b, "Hi"), /accepted/);
    assert.equal((await call(b)).links[a], "incoming");
    await call(b, "accept", a);
    await call(a, "message", b, "Hello");
    assert.equal((await call(b)).chats[a][0].text, "Hello");
    await call(b, "seen");
    assert.ok((await call(b)).seen > 0);
  });
  await t.test(
    "moderators can review reports but ordinary users cannot approve or read others’ chats",
    async () => {
      await assert.rejects(
        call(b, "approve", null, "c@example.org"),
        /Moderator/,
      );
      await call(a, "approve", null, "c@example.org");
      await call(c, "profile", null, { ...p, name: "C" });
      assert.deepEqual((await call(c)).chats, {});
      await call(b, "report", a, "review");
      assert.deepEqual((await call(b)).reports, []);
      const r = (await call(a)).reports[0];
      assert.equal(r.reason, "review");
      await call(a, "resolve", r.key);
      await call(a, "revoke", c);
      assert.equal((await call(c)).allowed, false);
    },
  );
  await t.test(
    "blocking removes both sides, bookmarks and messages, deletion cascades",
    async () => {
      await call(b, "block", a);
      assert.equal((await call(a)).people.length, 0);
      assert.deepEqual((await call(a)).saved, []);
      await assert.rejects(call(a, "message", b, "Hi"), /unavailable/);
      await call(b, "unblock", a);
      assert.deepEqual((await call(b)).chats, {});
      await call(b, "delete");
      assert.equal((await call(a)).people.length, 0);
    },
  );
});
