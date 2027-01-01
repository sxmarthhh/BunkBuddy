import { local, seed, request, handle, migration } from "./server.mjs";
import { score } from "../../src/matching.js";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
const count = 50;
const pair = (i) => handle(i % 2 ? i + 1 : i - 1);
for (const portal of ["hostel", "apartment"])
  await local(async (admin, connect) => {
    await seed(admin, portal);
    const clients = await Promise.all(
      Array.from({ length: count }, (_, i) => connect(i + 1)),
    );
    console.log(
      portal,
      (await admin.query("show server_version")).rows[0],
      (
        await admin.query(
          "select count(*) profiles from buddy_private.profiles",
        )
      ).rows[0],
    );
    assert.equal(new Set(clients.map((c) => c.processID)).size, count);
    async function burst(label, fn, check, rounds = 1) {
      let ms = [],
        bytes = 0,
        gz = 0,
        errors = [],
        elapsed = 0;
      for (let r = 0; r < rounds; r++) {
        const start = performance.now();
        const rows = await Promise.allSettled(
          clients.map(async (c, j) => {
            const at = performance.now();
            const data = await fn(c, j + 1, r);
            ms.push(performance.now() - at);
            return data;
          }),
        );
        elapsed += performance.now() - start;
        for (const [j, res] of rows.entries()) {
          if (res.status === "rejected") {
            errors.push(res.reason.message);
            continue;
          }
          check(res.value, j + 1, r);
          const raw = JSON.stringify(res.value);
          bytes += Buffer.byteLength(raw);
          gz += gzipSync(raw).length;
        }
      }
      ms.sort((a, b) => a - b);
      const pct = (p) => Math.round(ms[Math.ceil(p * ms.length) - 1] * 10) / 10;
      console.log(
        JSON.stringify({
          label,
          ok: ms.length,
          errors: errors.length,
          p50: pct(0.5),
          p95: pct(0.95),
          max: pct(1),
          meanBytes: Math.round(bytes / ms.length),
          meanGzip: Math.round(gz / ms.length),
          wallMs: Math.round(elapsed),
        }),
      );
      if (errors.length) throw Error(errors[0]);
    }
    await burst(
      "2.0 open",
      (c) => request(c, portal, 3),
      (d) => assert.equal(d.people.length, 999),
      3,
    );
    if (process.argv.includes("--baseline")) return;
    await admin.query(migration("scale"));
    await admin.query("analyze");
    const rpc = (c, a, t, p) => request(c, portal, 4, a, t, p);
    const yes = (x) => assert.equal(x, true);
    const versions = [],
      last = [];
    await burst(
      "2.1 open",
      async (c, i) => {
        const account = await rpc(c, "read");
        const page = await rpc(c, "page", null, { section: "Discover" });
        return { account, page };
      },
      ({ account, page }, i) => {
        assert.equal(account.links[pair(i)], "connected");
        assert.equal(account.people.length, 1);
        assert.equal(page.total, 998);
        assert.equal(page.people.length, 20);
        let prev = 101;
        for (const p of page.people) {
          assert.equal(p.points, score(account.me, p));
          assert.ok(prev >= p.points);
          prev = p.points;
          assert.ok(!p.name && !p.photo && !p.flat?.building);
        }
        versions[i] = account.version;
      },
      3,
    );
    await burst(
      "page two",
      (c) => rpc(c, "page", null, { offset: 20 }),
      (p) => assert.equal(p.people.length, 20),
      3,
    );
    await burst(
      "filters",
      (c, i) =>
        rpc(c, "page", null, {
          filters: { gender: i % 2 ? "Man" : "Woman", min: 30 },
        }),
      (p, i) => {
        assert.equal(p.people.length, 20);
        assert.ok(
          p.people.every(
            (row) =>
              row.gender === (i % 2 ? "Man" : "Woman") && row.points >= 30,
          ),
        );
      },
      3,
    );
    await burst(
      "thread open",
      (c, i) => rpc(c, "thread", pair(i)),
      (rows, i) => {
        assert.equal(rows.length, 10);
        last[i] = rows.at(-1).id;
      },
    );
    for (let r = 0; r < 3; r++) {
      await burst(
        "send",
        (c, i) => rpc(c, "message", pair(i), "Test " + i + " " + r),
        yes,
      );
      await burst(
        "inbox delta",
        (c, i) => rpc(c, "activity", null, { version: versions[i] }),
        (d) => assert.ok(d.partial && !d.people),
      );
      await burst(
        "thread delta",
        (c, i) => rpc(c, "thread", pair(i), { after: last[i] }),
        (rows, i) => {
          assert.equal(rows.length, 2);
          assert.equal(rows.filter((x) => x.mine).length, 1);
          last[i] = rows.at(-1).id;
        },
      );
    }
    await burst(
      "bookmark",
      (c, i) => rpc(c, "save", handle(i + 50), true),
      yes,
    );
    await burst("request", (c, i) => rpc(c, "request", handle(i + 50)), yes);
    await burst(
      "mixed",
      (c, i, r) => {
        switch ((i + r) % 5) {
          case 0:
            return rpc(c, "read");
          case 1:
            return rpc(c, "page", null, { section: "Saved" });
          case 2:
            return rpc(c, "message", pair(i), "Mixed " + r);
          case 3:
            return rpc(c, "thread", pair(i), { after: last[i] });
          default:
            return rpc(c, "page", null, { offset: r * 20 });
        }
      },
      (data, i, r) => {
        switch ((i + r) % 5) {
          case 0:
            return assert.equal(data.links[handle(i + 50)], "outgoing");
          case 1:
            return assert.equal(data.total, 1);
          case 2:
            return yes(data);
          case 3:
            return assert.ok(Array.isArray(data));
          default:
            return assert.equal(data.people.length, 20);
        }
      },
      10,
    );
  });
