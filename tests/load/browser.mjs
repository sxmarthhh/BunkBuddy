// Disposable loopback adapter for the real production bundle and SQL functions.
// No production keys. Auth, Storage HTTP and Realtime are simulated locally.
import { local, seed, request, uid, migration } from "./server.mjs";
import { createServer } from "node:http";
import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import assert from "node:assert/strict";
import { File } from "node:buffer";

await local(async (admin, connect) => {
  await seed(admin, "apartment");
  await admin.query(migration("scale"));
  const clients = await Promise.all(
    Array.from({ length: 50 }, (_, i) => connect(i + 1)),
  );
  const calls = {},
    storage = new Map(),
    active = new Set();
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost"),
      path = url.pathname;
    function send(data) {
      res.setHeader("Content-type", "application/json");
      res.end(JSON.stringify(data));
    }
    try {
      if (path === "/" || /^\/assets\/[\w.-]+$/.test(path)) {
        const file = path === "/" ? "/index.html" : path;
        const mime = {
          html: "text/html",
          js: "application/javascript",
          css: "text/css",
          woff2: "font/woff2",
          webp: "image/webp",
        };
        res.setHeader(
          "Content-type",
          mime[file.split(".").pop()] || "application/octet-stream",
        );
        return res.end(readFileSync("dist/test-app" + file));
      }
      if (path === "/favicon.ico") {
        res.writeHead(204);
        return res.end();
      }
      const i = Number(
          req.headers.authorization?.match(/^Bearer mock-(\d+)$/)?.[1],
        ),
        c = clients[i - 1];
      if (!c) {
        res.writeHead(401);
        return res.end();
      }
      if (path === "/auth/v1/user")
        return send({ id: uid(i), email: "fictional" + i + "@gmail.com" });
      const parts = [];
      for await (const part of req) parts.push(part);
      const body = Buffer.concat(parts);
      if (path === "/rest/v1/rpc/buddy_v4") {
        const { action, target, payload, portal } = JSON.parse(body);
        active.add(i);
        calls[action] = (calls[action] || 0) + 1;
        const data = await request(c, portal, 4, action, target, payload);
        if (action === "page")
          assert.ok(
            data.people.length <= (payload.section === "Group" ? 24 : 20),
          );
        return send(data);
      }
      if (path === "/rest/v1/buddy_signal")
        return send(
          (await c.query("select revision from public.buddy_signal")).rows,
        );
      if (path.startsWith("/storage/v1/object/")) {
        const name = path.split("/").at(-1);
        if (req.method === "POST") {
          const fields = await new Response(body, {
            headers: { "Content-Type": req.headers["content-type"] },
          }).formData();
          const img = [...fields.values()].find((x) => x instanceof File);
          assert.ok(img && img.type === "image/jpeg" && img.size <= 90000);
          await c.query(
            "insert into storage.objects(name,owner_id,bucket_id) values($1,auth.uid()::text,'bunkbuddy-media')",
            [name],
          );
          storage.set(name, Buffer.from(await img.arrayBuffer()));
          return send({ Key: name });
        }
        if (req.method === "GET") {
          await c.query(
            "select set_config('test.op','storage.object.get_authenticated',false)",
          );
          assert.equal(
            (
              await c.query("select name from storage.objects where name=$1", [
                name,
              ])
            ).rowCount,
            1,
          );
          res.setHeader("Content-Type", "image/jpeg");
          return res.end(storage.get(name));
        }
        if (req.method === "DELETE") {
          await c.query("delete from storage.objects where name=any($1)", [
            JSON.parse(body).prefixes,
          ]);
          return send([]);
        }
      }
      throw Error("Unexpected path: " + path);
    } catch (e) {
      console.error(e.message);
      res.statusCode = 400;
      send({ message: e.message });
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const origin = "http://127.0.0.1:" + server.address().port;
    execFileSync("npm", ["run", "build", "--", "--outDir", "dist/test-app"], {
      env: {
        ...process.env,
        VITE_SUPABASE_URL: origin,
        VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
      },
    });
    const child = spawn("python", ["-u", "tests/load/browser.py", origin], {
      stdio: "inherit",
    });
    const [status] = await once(child, "exit");
    console.log("Active accounts", active.size, "RPC counts", calls);
    assert.equal(status, 0);
    assert.equal(active.size, 50);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
