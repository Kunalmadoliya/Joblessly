// Load tests company search and resume upload, which run as background jobs. See load/README.md.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import pg from "pg";
import { addUsers, appReady, BASE, compose, databaseReady, DB, next, PORT, portFree, root, safeEnv, wait } from "./lib.mjs";

const REAL = process.env.JOBS_REAL === "1";
const COMPANIES = process.env.COMPANIES?.split(",");
const SEARCHES = COMPANIES?.length ?? Number(process.env.SEARCHES ?? 20);
const RESUMES = Number(process.env.RESUMES ?? 20);
const INNGEST_PORT = 8299;
const tmp = mkdtempSync(join(tmpdir(), "joblessly-jobs-"));
const LOG = join(tmp, "calls.jsonl");
const pct = (list, p) => [...list].sort((a, b) => a - b)[Math.max(0, Math.ceil(list.length * p) - 1)];
const secs = (ms) => +(ms / 1000).toFixed(1);

/** A small one-page PDF of a made-up person's resume. */
function resumePdf() {
  const lines = `Test Person|Email: test.person@example.com  Phone: +91 98765 43210  Pune|Summary|Developer who builds web apps for small teams with React, Node.js and PostgreSQL.|Education|B.Tech in Computer Science, Example Institute of Technology, 2022 to 2026, CGPA 8.4|Experience|Software intern at Example Labs, May 2025 to August 2025|Built a billing service in Node.js that handled 12,000 invoices a month|Cut the report page load time from 6 seconds to 2 seconds with better queries|Wrote 80 tests and moved the team to weekly releases|Projects|Campus Rides: a ride sharing app used by 900 students, built with React and PostgreSQL|Note Finder: a search tool for lecture notes with 3,000 uploaded files|Expense Split: a mobile web app to share trip costs, with offline support|Skills|JavaScript, TypeScript, React, Next.js, Node.js, PostgreSQL, Redis, Docker, Git, testing|Achievements|Won second place among 140 teams at a state level hackathon in 2024|Ran the campus coding club for two years and taught 200 first year students|Solved 600 problems on coding sites and mentored five juniors for placements|Certifications|Cloud basics course, 2024, and database design course, 2025|Languages: English, Hindi and Marathi. Available to join full time from June 2026.|Interests: open source, teaching, long distance running and building small tools that people use every day`.split("|");
  const text = `BT /F1 9 Tf 40 800 Td 16 TL ${lines.map((l) => `(${l}) Tj T*`).join(" ")} ET`;
  const objs = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${text.length}>>stream\n${text}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  let out = "%PDF-1.4\n";
  const at = objs.map((o, i) => {
    const pos = out.length;
    out += `${i + 1} 0 obj${o}endobj\n`;
    return pos;
  });
  const xref = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return out;
}

async function api(cookie, path, body) {
  const res = await fetch(BASE + path, { method: body ? "POST" : "GET", headers: { Cookie: cookie, "content-type": "application/json" }, body: body && JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${path} ${res.status} ${json?.error?.message ?? ""}`);
  return json.data;
}

const DEADLINE = Date.now() + 9 * 60_000;

async function search(cookie, query) {
  const start = Date.now();
  await api(cookie, "/api/companies/search", { query });
  for (;;) {
    await wait(500);
    const feed = (await api(cookie, "/api/feed")).reverse();
    const end = feed.find((e) => e.type === "crawl.progress" && ["done", "failed"].includes(e.status));
    if (end || Date.now() > DEADLINE) {
      const started = feed.find((e) => e.status === "resolving");
      const stages = feed.map((e) => ({ at: secs(new Date(e.at) - start), what: e.message ?? e.type }));
      return { ok: end?.status === "done", queued: new Date(started?.at ?? Date.now()) - start, total: new Date(end?.at ?? Date.now()) - start, stages };
    }
  }
}

async function resume(cookie, userId) {
  const start = Date.now();
  const ticket = await api(cookie, "/api/v1/resumes/upload-url", { fileName: "resume.pdf", size: 3000, mime: "application/pdf" });
  // The browser would send the file to ImageKit here. The fake ImageKit uses the user's id as the file id.
  await api(cookie, `/api/v1/resumes/${ticket.resumeId}/uploaded`, { fileId: userId });
  let status = "checking";
  let accepted = 0;
  while (["checking", "parsing"].includes(status) && Date.now() < DEADLINE) {
    await wait(1500);
    const s = await api(cookie, `/api/v1/resumes/${ticket.resumeId}`);
    status = s.status;
    if (status === "parsing" && !accepted) accepted = Date.now() - start;
    if (s.error) status += `: ${s.error}`;
  }
  return { ok: status === "parsed", status, total: Date.now() - start };
}

const stop = (p) => p && (process.platform === "win32" ? spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" }) : p.kill());
const children = [];
try {
  if (!existsSync(join(root, ".next/BUILD_ID"))) throw new Error("Run `npm run test:load` or `npm run build` once first.");
  await portFree(PORT);
  await portFree(INNGEST_PORT);
  writeFileSync(join(tmp, "resume.pdf"), resumePdf(), "latin1");
  writeFileSync(LOG, "");
  const env = {
    ...safeEnv(),
    INNGEST_DEV: `http://127.0.0.1:${INNGEST_PORT}`,
    OPENAI_API_KEY: "fake",
    TAVILY_API_KEY: "fake",
    IMAGEKIT_PUBLIC_KEY: "fake",
    IMAGEKIT_PRIVATE_KEY: "fake",
    IMAGEKIT_URL_ENDPOINT: "https://ik.example.test",
    JOBS_REAL: REAL ? "1" : "",
    JOBS_LOG: LOG,
    JOBS_RESUME: join(tmp, "resume.pdf"),
  };
  if (REAL) {
    // Only the keys for the services being timed. The database and everything else stay local.
    const own = parseEnv(readFileSync(join(root, ".env.local"), "utf8"));
    for (const k of ["OPENAI_API_KEY", "OPENAI_MODEL", "OPENAI_EMBEDDING_MODEL", "TAVILY_API_KEY"]) if (own[k]) env[k] = own[k];
    if (!own.OPENAI_EMBEDDING_MODEL) delete env.OPENAI_EMBEDDING_MODEL;
  }
  compose("down", "-v");
  compose("up", "-d");
  await databaseReady();
  const pool = new pg.Pool({ connectionString: DB, max: 2 });
  const cookies = await addUsers(pool, Math.max(SEARCHES, RESUMES));
  await pool.end();

  const log = [];
  const start = (cmd, args, opts) => {
    const p = spawn(cmd, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"], ...opts });
    children.push(p);
    for (const s of [p.stdout, p.stderr]) s.on("data", (d) => log.push(String(d)) > 300 && log.shift());
  };
  start(process.execPath, ["-r", join(root, "load/outside-services.cjs"), next, "start", "-p", String(PORT)]);
  await appReady(BASE, cookies[0], log);
  start("npx", ["--yes", "inngest-cli@1.60.0", "dev", "--no-discovery", "-p", String(INNGEST_PORT), "-u", `${BASE}/api/inngest`], { shell: process.platform === "win32" });
  for (let i = 0; ; i++) {
    const info = await fetch(`http://127.0.0.1:${INNGEST_PORT}/dev`).then((r) => r.json(), () => null);
    if (info?.functions?.length) break;
    if (i > 60) throw new Error(`Inngest didn't find the app's jobs.\n${log.slice(-10).join("")}`);
    await wait(500);
  }

  console.log(`${SEARCHES} searches and ${RESUMES} resumes at the same time, ${REAL ? "real" : "fake"} outside services`);
  const [searches, resumes] = await Promise.all([
    Promise.all(Array.from({ length: SEARCHES }, (_, i) => search(cookies[i], COMPANIES?.[i] ?? `Company${i}x`))),
    Promise.all(Array.from({ length: RESUMES }, (_, i) => resume(cookies[i], `load-${i + 1}`))),
  ]);
  const row = (list, f) => ({ "half within s": secs(pct(list.map(f), 0.5)), "95% within s": secs(pct(list.map(f), 0.95)), "slowest s": secs(Math.max(...list.map(f))) });
  const table = {};
  if (SEARCHES) {
    table["search: waiting in line"] = row(searches, (s) => s.queued);
    table["search: working"] = row(searches, (s) => s.total - s.queued);
    table["search: total"] = row(searches, (s) => s.total);
  }
  if (RESUMES) table["resume: total"] = row(resumes, (r) => r.total);
  console.table(table);
  console.log(`Finished: ${searches.filter((s) => s.ok).length}/${SEARCHES} searches, ${resumes.filter((r) => r.ok).length}/${RESUMES} resumes`);
  const bad = resumes.find((r) => !r.ok);
  if (bad) console.log("A resume ended as", bad.status);
  if (process.env.DETAILS) for (const [i, s] of searches.entries()) console.log(COMPANIES?.[i] ?? i, JSON.stringify(s));

  const calls = {};
  for (const line of readFileSync(LOG, "utf8").trim().split("\n").filter(Boolean)) {
    const c = JSON.parse(line);
    (calls[c.name] ??= []).push(c);
    if (process.env.DETAILS) console.log(line);
  }
  console.table(Object.fromEntries(Object.entries(calls).map(([k, v]) => [k, { calls: v.length, "median ms": pct(v.map((c) => c.ms), 0.5), "slowest ms": Math.max(...v.map((c) => c.ms)), "not ok": v.filter((c) => c.status !== 200).length }])));
  const errors = log.filter((l) => /error|⨯/i.test(l));
  if (errors.length) console.log("Log lines with errors:\n" + errors.slice(-4).join("").slice(0, 1500));
} finally {
  children.reverse().forEach(stop);
  compose("down", "-v");
}
