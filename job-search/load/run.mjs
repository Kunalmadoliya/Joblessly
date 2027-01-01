// Finds how many people can use the app at once before it slows down. See load/README.md.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { addUsers, appReady, compose, databaseReady, DB, must, next, PORT, portFree, root, safeEnv, wait } from "./lib.mjs";

const LEVELS = (process.env.LEVELS ?? "50,100,200,400,800,1200,1600,2000").split(",").map(Number);
const USERS = Math.max(...LEVELS);
const MAX_P95_MS = 1000;
const MAX_ERRORS = 0.01;
const SERVERS = Number(process.env.SERVERS ?? 1);
const PORTS = Array.from({ length: SERVERS }, (_, i) => PORT + i);
const BASES = PORTS.map((p) => `http://localhost:${p}`);
const tmp = mkdtempSync(join(tmpdir(), "joblessly-load-"));

async function seed() {
  const pool = new pg.Pool({ connectionString: DB, max: 4 });
  const cookies = await addUsers(pool, USERS);
  await pool.query(`insert into companies (domain, name, industry, crawl_status) select 'company' || i || '.test', 'Company ' || i, 'Software', 'done' from generate_series(1, 500) i`);
  await pool.query(`insert into contacts (company_id, kind, value, source) select id, 'email', 'hr@' || domain, 'crawled' from companies`);
  const some = (n) => `from "user" u cross join lateral (select c.id, c.name, c.domain from companies c order by md5(u.id || c.domain) limit ${n}) c`;
  await pool.query(`insert into pipeline_entries (user_id, company_id, contact_id) select u.id, c.id, (select k.id from contacts k where k.company_id = c.id limit 1) ${some(30)}`);
  await pool.query(`insert into emails (user_id, company_id, to_address, subject, body, status, sent_at) select u.id, c.id, 'hr@' || c.domain, 'Application', repeat('Hello, I would like to apply. ', 30), 'sent', now() ${some(10)}`);
  await pool.query(`insert into crawl_jobs (user_id, company_id, query, status) select u.id, c.id, c.name, 'done' ${some(5)}`);
  await pool.query(`insert into callbacks (user_id, entry_id, due_at) select user_id, id, now() + interval '1 day' from (select *, row_number() over (partition by user_id order by id) n from pipeline_entries) p where n <= 3`);
  await pool.query("vacuum analyze");
  await pool.end();
  writeFileSync(join(tmp, "sessions.json"), JSON.stringify(cookies));
  return cookies;
}

/** Every signed-in tab keeps one /api/events connection open, so each simulated person does too. */
function openStreams(cookies, n) {
  const agent = new http.Agent({ maxSockets: Infinity });
  const state = { live: 0, failed: 0 };
  const reqs = cookies.slice(0, n).map((Cookie, i) => {
    const req = http.get(`${BASES[i % SERVERS]}/api/events`, { agent, headers: { Cookie } }, (res) => {
      if (res.statusCode !== 200) state.failed++;
      else res.once("data", () => state.live++);
      res.on("error", () => undefined);
      res.resume();
    });
    req.on("error", () => state.failed++);
    return req;
  });
  return { state, close: () => reqs.forEach((r) => r.destroy()) };
}

function runK6(vus) {
  const out = join(tmp, `k6-${vus}.json`);
  const args = ["run", "--quiet", "-e", `BASE_URLS=${BASES.join(",")}`, "-e", `VUS=${vus}`, "-e", `SESSIONS=${join(tmp, "sessions.json")}`, "-e", `OUT=${out}`];
  if (process.env.DURATION) args.push("-e", `DURATION=${process.env.DURATION}`);
  return new Promise((resolve, reject) => {
    const p = spawn("k6", [...args, "load/users.js"], { cwd: root, stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => (err = (err + d).slice(-2000)));
    p.on("error", reject);
    p.on("exit", (code) => (existsSync(out) ? resolve(JSON.parse(readFileSync(out, "utf8"))) : reject(new Error(`k6 exited with ${code}\n${err}`))));
  });
}

const env = safeEnv();
const servers = [];
try {
  for (const port of PORTS) await portFree(port);
  compose("down", "-v");
  compose("up", "-d");
  if (!process.env.SKIP_BUILD) must(process.execPath, [next, "build"], { env });
  await databaseReady();
  console.log(`Adding ${USERS} test users...`);
  const cookies = await seed();

  const log = [];
  for (const port of PORTS) {
    const server = spawn(process.execPath, [...(process.env.SERVER_NODE_ARGS?.split(" ") ?? []), next, "start", "-p", String(port)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
    servers.push(server);
    for (const s of [server.stdout, server.stderr]) s.on("data", (d) => log.push(String(d)) > 200 && log.shift());
  }
  for (const base of BASES) await appReady(base, cookies[0], log);

  let best = 0;
  const table = [];
  for (const vus of LEVELS) {
    const streams = openStreams(cookies, vus);
    await wait(5000);
    const m = await runK6(vus);
    const d = m["http_req_duration{phase:steady}"].values;
    const checks = m["checks{phase:steady}"].values.rate;
    const pass = d["p(95)"] <= MAX_P95_MS && checks >= 1 - MAX_ERRORS && streams.state.live >= vus * (1 - MAX_ERRORS);
    table.push({
      users: vus,
      "req/s": +m.http_reqs.values.rate.toFixed(1),
      "median ms": Math.round(d.med),
      "p95 ms": Math.round(d["p(95)"]),
      "p99 ms": Math.round(d["p(99)"]),
      "errors %": +((1 - checks) * 100).toFixed(2),
      "live streams": streams.state.live,
      result: pass ? "ok" : "too slow",
    });
    console.log(JSON.stringify(table.at(-1)));
    if (!pass) {
      const slow = Object.entries(m).flatMap(([k, v]) => (k.includes("name:") ? [[k.match(/name:([^,}]+)/)[1], Math.round(v.values["p(95)"])]] : []));
      console.log("p95 ms by address:", Object.fromEntries(slow.sort((a, b) => b[1] - a[1])));
    }
    streams.close();
    if (!pass) break;
    best = vus;
    await wait(5000);
  }
  console.table(table);
  console.log(`Passed up to ${best} people at once (95% of requests under ${MAX_P95_MS} ms, under ${MAX_ERRORS * 100}% errors).`);
  if (log.some((l) => /error/i.test(l))) console.log("Server log had errors:\n" + log.filter((l) => /error/i.test(l)).slice(-3).join("").slice(0, 1500));
} finally {
  servers.forEach((s) => s.kill());
  compose("down", "-v");
}
