import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { defaultProfile } from "../src/matching.js";

const setup = readFileSync(
  process.env.BUDDY_V1 || "supabase/setup.sql",
  "utf8",
);
const patch = readFileSync("supabase/privacy.sql", "utf8");
const gmail = readFileSync("supabase/gmail.sql", "utf8");
const [alice, bob, cara, dev] = [1, 2, 3, 4].map(
  (n) => "00000000-0000-4000-8000-00000000000" + n,
);
const fixture = (name, gender) => ({
  ...defaultProfile,
  name,
  gender,
  bio: name + " personal bio",
  branch: "private-" + name,
  listing: name + " phone number",
  photo: "data:image/jpeg;base64,BBBB",
});
const pa = fixture("Alice", "Woman"),
  pb = fixture("Bob", "Man"),
  pc = fixture("Cara", "Woman");
function hidden(data, name, uid) {
  const value = JSON.stringify(data);
  for (const s of [
    name,
    uid,
    name.toLowerCase() + "@example.org",
    name.toLowerCase() + "@gmail.com",
  ])
    assert.ok(!value.includes(s), "Unexpected identity in response: " + s);
}
test("Anonymous discovery and bilateral consent on PostgreSQL", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
 create role anon;
 create role authenticated;
 create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,banned_until timestamptz);
 create table auth.identities(user_id uuid references auth.users on delete cascade,provider text,identity_data jsonb);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid',true)::uuid$$;
 insert into auth.users values ('${alice}','alice@example.org',now(),null),('${bob}','bob@example.org',now(),null),('${cara}','cara@gmail.com',now(),null);`);
  await db.exec(setup);
  await db.exec(
    "insert into buddy_private.members values ('alice@example.org',true),('bob@example.org',false)",
  );
  if (!process.env.BUDDY_V1)
    assert.ok(setup.endsWith(patch.slice(patch.indexOf("-- Never use"))));
  await t.test(
    "Existing moderator survives upgrade, old API locked and RLS enabled",
    async () => {
      if (!process.env.BUDDY_V1)
        await db.exec(
          `create function public.buddy(text,uuid,jsonb) returns text language sql as $$select 'old'$$;grant execute on function public.buddy(text,uuid,jsonb) to authenticated;`,
        );
      const out = await db.exec(patch);
      const status = out.at(-1).rows[0];
      assert.equal(status.privacy_ready, true);
      assert.equal(status.old_api_locked, true);
      assert.equal(+status.admins, 1);
      assert.equal(
        +(
          await db.query(
            "select count(*) n from pg_tables where (schemaname='buddy_private' or tablename='buddy_signal') and rowsecurity",
          )
        ).rows[0].n,
        8,
      );
      await db.exec("set role anon");
      await assert.rejects(
        db.query("select public.buddy_v2()"),
        /permission denied/,
      );
      await db.exec("reset role;set role authenticated");
      await assert.rejects(
        db.query("select public.buddy('read',null,null)"),
        /permission denied/,
      );
      await assert.rejects(
        db.query("select * from buddy_private.profiles"),
        /permission denied/,
      );
    },
  );
  async function call(uid, action = "read", target = null, payload = null) {
    await db.query("select set_config('test.uid',$1,false)", [uid]);
    return (
      await db.query("select public.buddy_v2($1,$2,$3) result", [
        action,
        target,
        JSON.stringify(payload),
      ])
    ).rows[0].result;
  }
  let a, b;
  await t.test(
    "Only approved members can participate, signal rows are isolated",
    async () => {
      assert.equal((await call(cara)).allowed, false);
      await assert.rejects(call(cara, "profile", null, pc), /approval/);
      await assert.rejects(
        call(alice, "profile", null, { ...pa, prefs: [0] }),
        /profile fields/,
      );
      await assert.rejects(
        call(alice, "profile", null, { ...pa, photo: "invalid" }),
        /profile fields/,
      );
      await call(alice, "profile", null, { ...pa, id: bob });
      await call(bob, "profile", null, pb);
      const data = await call(alice);
      assert.equal(data.me.id, alice);
      assert.deepEqual(
        (await db.query("select id from public.buddy_signal")).rows,
        [{ id: alice }],
      );
      b = data.people[0].id;
      a = (await call(bob)).people[0].id;
      assert.notEqual(a, alice);
      assert.notEqual(b, bob);
      await assert.rejects(call(alice, "request", bob), /unavailable/);
    },
  );
  await t.test(
    "Before consent no name, free text, photo, email or auth ID crosses the API",
    async () => {
      const data = await call(alice);
      hidden(data, "Bob", bob);
      assert.deepEqual(Object.keys(data.people[0]).sort(), [
        "block",
        "gender",
        "hard",
        "id",
        "prefs",
        "room",
        "vacancy",
        "year",
      ]);
      assert.equal(data.people[0].gender, "Man");
      assert.equal(data.people[0].vacancy, true);
      await call(bob, "profile", null, { ...pb, shareBranch: true });
      assert.equal((await call(alice)).people[0].branch, undefined);
      await call(bob, "profile", null, {
        ...pb,
        shareBranch: true,
        branch: "ECE",
      });
      assert.equal((await call(alice)).people[0].branch, "ECE");
      await call(bob, "profile", null, { ...pb, branch: "ECE" });
      assert.equal((await call(alice)).people[0].branch, undefined);
    },
  );
  await t.test(
    "Visibility and required preferences apply to requests",
    async () => {
      await call(bob, "profile", null, { ...pb, visible: false });
      assert.equal((await call(alice)).people.length, 0);
      await assert.rejects(call(alice, "request", b), /unavailable/);
      await call(bob, "profile", null, {
        ...pb,
        prefs: [0, ...pb.prefs.slice(1)],
        hard: [0],
      });
      await assert.rejects(call(alice, "request", b), /Required preferences/);
      await call(bob, "profile", null, pb);
    },
  );
  await t.test(
    "Saved, requested, declined and reported identities stay hidden on both sides",
    async () => {
      await call(alice, "save", b, true);
      assert.deepEqual((await call(alice)).saved, [b]);
      await call(alice, "request", b);
      await assert.rejects(call(alice, "accept", b), /incoming/);
      await assert.rejects(call(alice, "message", b, "Hi"), /accepted/);
      const data = await call(bob);
      assert.equal(data.links[a], "incoming");
      assert.equal(data.events[0].id, a);
      hidden(data, "Alice", alice);
      hidden(await call(alice), "Bob", bob);
      await call(bob, "disconnect", a);
      await call(alice, "report", b, "review");
      const owner = await call(alice);
      hidden(owner, "Bob", bob);
      assert.equal(owner.reports[0].id, b);
      await call(alice, "resolve", owner.reports[0].key);
      hidden(await call(bob), "Alice", alice);
    },
  );
  await t.test(
    "Acceptance unlocks only the pair, with no email or authentication identifier",
    async () => {
      await call(alice, "request", b);
      await call(bob, "accept", a);
      await call(alice, "message", b, "Hello");
      const data = await call(bob);
      assert.equal(data.chats[a][0].text, "Hello");
      assert.equal(data.people[0].name, "Alice");
      assert.equal(data.people[0].listing, pa.listing);
      assert.equal(data.people[0].photo, pa.photo);
      assert.equal((await call(alice)).people[0].bio, pb.bio);
      assert.ok(!JSON.stringify(data).includes("alice@example.org"));
      assert.ok(!JSON.stringify(data).includes(alice));
      await call(bob, "seen");
      assert.ok((await call(bob)).seen > 0);
      await assert.rejects(
        call(bob, "approve", null, "cara@gmail.com"),
        /Moderator/,
      );
      await call(alice, "approve", null, "cara@gmail.com");
      await call(cara, "profile", null, pc);
      const third = await call(cara);
      hidden(third, "Bob", bob);
      hidden(third, "Alice", alice);
      assert.deepEqual(third.chats, {});
      await call(alice, "revoke", null, "cara@gmail.com");
      assert.equal((await call(cara)).allowed, false);
    },
  );
  await t.test(
    "Gmail upgrade preserves aliases, chats, moderator and existing revocations",
    async () => {
      await db.exec(`reset role;
      insert into auth.users values ('${dev}','dev@gmail.com',now(),null);
      insert into auth.identities values
       ('${cara}','google','{"email":"cara@gmail.com","email_verified":true}'),
       ('${dev}','google','{"email":"Dev@gmail.com","email_verified":true}');`);
      const status = (await db.exec(gmail)).at(-1).rows[0];
      assert.equal(status.gmail_ready, true);
      assert.equal(+status.admins, 1);
      assert.equal(+status.suspensions, 1);
      assert.equal(+status.verified_gmail_accounts, 2);
      await db.exec("set role authenticated");
      assert.equal((await call(alice)).admin, true);
      assert.equal((await call(bob)).chats[a][0].text, "Hello");
      assert.equal((await call(alice)).links[b], "connected");
      assert.deepEqual(await call(cara), { allowed: false, suspended: true });
      await assert.rejects(
        db.query("select * from buddy_private.suspensions"),
        /permission denied/,
      );
      await db.exec("reset role; set role anon");
      await assert.rejects(
        db.query("select public.buddy_v2()"),
        /permission denied/,
      );
      await db.exec("reset role; set role authenticated");
    },
  );
  async function asOwner(sql) {
    await db.exec("reset role;" + sql + ";set role authenticated");
  }
  await t.test(
    "Reject unverified, mismatched, non-Gmail, non-Google and banned identities",
    async () => {
      for (const [address, provider, identity, verified, confirmed, ban] of [
        ["dev@gmail.com", "google", "dev@gmail.com", false, "now()", "null"],
        ["dev@gmail.com", "google", "other@gmail.com", true, "now()", "null"],
        [
          "dev@gmail.com.example",
          "google",
          "dev@gmail.com.example",
          true,
          "now()",
          "null",
        ],
        ["dev@company.org", "google", "dev@company.org", true, "now()", "null"],
        ["dev@gmail.com", "email", "dev@gmail.com", true, "now()", "null"],
        ["dev@gmail.com", "google", "dev@gmail.com", true, "null", "null"],
        [
          "dev@gmail.com",
          "google",
          "dev@gmail.com",
          true,
          "now()",
          "now()+interval '1 day'",
        ],
      ]) {
        await asOwner(`update auth.users set email='${address}',email_confirmed_at=${confirmed},banned_until=${ban} where id='${dev}';
      update auth.identities set provider='${provider}',identity_data='{"email":"${identity}","email_verified":${verified}}' where user_id='${dev}'`);
        assert.equal((await call(dev)).allowed, false);
        await assert.rejects(call(dev, "profile", null, pc), /unavailable/);
      }
      await asOwner(
        `update auth.users set banned_until=null where id='${dev}'`,
      );
    },
  );
  await t.test(
    "Fresh Gmail signup needs no member record and gets anonymous access only",
    async () => {
      assert.deepEqual(await call(dev), { allowed: true, me: null });
      await call(dev, "profile", null, { ...pc, name: "Dev" });
      await asOwner(gmail);
      const data = await call(dev);
      assert.equal(data.admin, false);
      assert.equal(data.people.length, 2);
      hidden(data, "Alice", alice);
      hidden(data, "Bob", bob);
      assert.deepEqual(data.suspendedProfiles, []);
      assert.deepEqual(data.chats, {});
      await assert.rejects(call(dev, "suspend", b), /Moderator/);
      await assert.rejects(
        call(dev, "restore", null, "cara@gmail.com"),
        /Moderator/,
      );
      await assert.rejects(call(dev, "message", b, "Hey"), /accepted/);
      await call(dev, "request", b);
      const incoming = await call(bob);
      const id = Object.keys(incoming.links).find(
        (k) => incoming.links[k] === "incoming",
      );
      hidden(incoming, "Dev", dev);
      await call(bob, "accept", id);
      await call(dev, "message", b, "Test");
      assert.equal((await call(bob)).chats[id][0].text, "Test");
      await call(bob, "disconnect", id);
      hidden(await call(bob), "Dev", dev);
      await call(bob, "report", id, "review");
      const report = (await call(alice)).reports[0];
      assert.equal(report.id, id);
      await call(alice, "suspend", report.id);
      assert.equal((await call(dev)).suspended, true);
      await assert.rejects(call(dev, "profile", null, pc), /unavailable/);
      assert.equal((await call(bob)).people.length, 1);
      assert.ok((await call(alice)).suspendedProfiles.includes(id));
      await call(alice, "restore", id);
      assert.equal((await call(dev)).allowed, true);
      await call(alice, "suspend", null, " Dev@Gmail.com ");
      await assert.rejects(
        call(alice, "suspend", null, "alice@example.org"),
        /Cannot suspend/,
      );
      await call(dev, "delete");
      await asOwner(`insert into auth.users values ('${dev}','dev@gmail.com',now(),null);
      insert into auth.identities values ('${dev}','google','{"email":"dev@gmail.com","email_verified":true}')`);
      assert.equal((await call(dev)).suspended, true);
      await call(alice, "restore", null, "dev@gmail.com");
      assert.deepEqual(await call(dev), { allowed: true, me: null });
    },
  );
  await t.test(
    "Disconnect, re-request, block, unblock and deletion never restore previous visibility",
    async () => {
      await call(bob, "disconnect", a);
      hidden(await call(alice), "Bob", bob);
      hidden(await call(bob), "Alice", alice);
      await call(bob, "request", a);
      hidden(await call(alice), "Bob", bob);
      await call(alice, "accept", b);
      await call(bob, "block", a);
      const blocked = await call(bob);
      hidden(blocked, "Alice", alice);
      assert.deepEqual(blocked.blocked, [a]);
      assert.equal((await call(alice)).people.length, 0);
      assert.deepEqual((await call(alice)).saved, []);
      await assert.rejects(call(alice, "message", b, "Hi"), /unavailable/);
      await call(bob, "unblock", a);
      assert.deepEqual((await call(bob)).chats, {});
      hidden(await call(bob), "Alice", alice);
      await call(bob, "delete");
      assert.equal((await call(alice)).people.length, 0);
    },
  );
});
