// Creates a fresh cluster. No host or database URL is accepted.
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import pg from "pg";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaultProfile } from "../../src/matching.js";
import { emptyFlat, areas } from "../../src/apartment.js";
export const sql = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
export const migration = (name) => sql("../../supabase/" + name + ".sql");
export const uid = (i) =>
  "02100000-0000-4000-8000-" + String(i).padStart(12, "0");
export const handle = (i) =>
  ((i * 2654435761) >>> 0).toString(16).padStart(8, "0") +
  "-0000-4000-8000-" +
  String(i).padStart(12, "0");
export async function local(run) {
  const dir = mkdtempSync(join(tmpdir(), "buddy-"));
  const bin = process.env.PG_BIN;
  const launch = (cmd, args) =>
    execFileSync(bin ? join(bin, cmd) : cmd, args, { stdio: "pipe" });
  let started = false;
  const clients = [],
    password = randomUUID(),
    port = 32000 + Math.floor(Math.random() * 15000);
  writeFileSync(dir + "-pw", password + "\n", { mode: 0o600 });
  try {
    launch("initdb", [
      "-D",
      dir,
      "-U",
      "bench",
      "-A",
      "scram-sha-256",
      "--pwfile=" + dir + "-pw",
      "-E",
      "UTF8",
      "--locale=C",
    ]);
    launch("pg_ctl", [
      "-D",
      dir,
      "-l",
      dir + "/server.log",
      "-o",
      "-h 127.0.0.1 -k '' -p " +
        port +
        " -c shared_buffers=64MB -c work_mem=2MB -c jit=off -c max_connections=65",
      "-w",
      "start",
    ]);
    started = true;
    async function connect(i) {
      const c = new pg.Client({
        host: "127.0.0.1",
        port,
        password,
        database: "postgres",
        user: "bench",
        ssl: false,
        statement_timeout: 30000,
      });
      await c.connect();
      clients.push(c);
      if (i) {
        await c.query("set role authenticated");
        await c.query("select set_config('test.uid',$1,false)", [uid(i)]);
      }
      return c;
    }
    const admin = await connect();
    await admin.query(sql("./bootstrap.sql"));
    for (const name of ["setup", "gmail", "portals"])
      await admin.query(migration(name));
    await run(admin, connect);
  } catch (e) {
    try {
      console.error(readFileSync(dir + "/server.log", "utf8").slice(-1300));
    } catch {}
    throw e;
  } finally {
    await Promise.allSettled(clients.map((c) => c.end()));
    if (started) launch("pg_ctl", ["-D", dir, "-m", "fast", "-w", "stop"]);
    rmSync(dir + "-pw", { force: true });
    rmSync(dir, { recursive: true, force: true });
  }
}
export function profile(i, mode) {
  const p = {
    ...defaultProfile,
    name: "Student " + i,
    block: "Block " + (1 + (i % 24)),
    gender: i % 2 ? "Man" : "Woman",
    year: i % 3 ? "2nd year" : "1st year",
    shareBranch: !!(i % 2),
    listing: i % 4 ? "" : "Open spot",
    prefs: [3, 3, 2, 3, 3, 5, 3, 3, 3, 2].map(
      (n, k) => (i * 31 + k * 73 + Math.floor(i / (k + 2))) % n,
    ),
  };
  if (mode === "hostel") return p;
  delete p.block;
  delete p.room;
  delete p.listing;
  return {
    ...p,
    flat: {
      ...emptyFlat,
      area: areas[i % 8],
      rent: String(6000 + i * 5),
      move: "2027-07-01",
      building: "Private residence",
      wants: "Happy to share cooking duties. Quiet after dinner.",
    },
  };
}
export async function seed(admin, portal) {
  const students = Array.from({ length: 1000 }, (_, k) => ({
    id: uid(k + 1),
    buddy_id: handle(k + 1),
    email: "fictional" + (k + 1) + "@gmail.com",
    card: profile(k + 1, portal),
  }));
  await admin.query(
    "create temp table fixtures(id uuid, buddy_id uuid,email text,card jsonb)",
  );
  await admin.query(
    "insert into fixtures select * from jsonb_populate_recordset(null::fixtures,$1)",
    [JSON.stringify(students)],
  );
  await admin.query(`
 insert into auth.users select id,email,now(),null from fixtures;
 insert into auth.identities select id,'google',jsonb_build_object('email',email,'email_verified',true) from fixtures;
 insert into buddy_private.profiles(id,buddy_id,info,apartment) select id,buddy_id,case when card ? 'flat' then '{}' else card end,case when card ? 'flat' then card end from fixtures;
 insert into public.buddy_signal(id) select id from fixtures;
 insert into buddy_private.links(sender,recipient,accepted,origin) select a.id,b.id,true,'${portal}' from (select id,row_number() over(order by id) n from fixtures) a join (select id,row_number() over(order by id) n from fixtures) b on b.n=a.n+1 where a.n%2=1;
 insert into buddy_private.notes(pair,author,body,sent) select id,sender,'Synthetic message '||n,1700000000000+n from buddy_private.links cross join generate_series(1,10) n;
 analyze;`);
}
export async function request(
  c,
  portal,
  v,
  action = "read",
  target = null,
  payload = null,
) {
  const q = await c.query(
    "select public.buddy_v" + v + "($1,$2,$3,$4) as result",
    [action, target, payload == null ? null : JSON.stringify(payload), portal],
  );
  return q.rows[0].result;
}
