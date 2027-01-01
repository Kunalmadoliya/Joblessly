// Shared by the load tests: a safe environment, the throwaway database, and signed-in test users.
import { spawnSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import http from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const next = join(root, "node_modules/next/dist/bin/next");
export const PORT = 3100;
export const BASE = `http://localhost:${PORT}`;
export const DB = "postgresql://load:load@127.0.0.1:5434/load";
const SECRET = "load-test-secret-load-test-secret-load-test";
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Next.js reads .env files by itself, but never over a variable that is already set. Blanking every name
// found there keeps the live database and all real keys out of the test.
export function safeEnv() {
  const env = { ...process.env };
  for (const f of readdirSync(root).filter((f) => f.startsWith(".env"))) {
    for (const k of Object.keys(parseEnv(readFileSync(join(root, f), "utf8")))) env[k] = "";
  }
  delete env.OPENAI_MODEL;
  return Object.assign(env, {
    NODE_ENV: "production",
    DATABASE_URL: DB,
    REDIS_URL: "redis://127.0.0.1:6381",
    BETTER_AUTH_SECRET: SECRET,
    BETTER_AUTH_URL: BASE,
    NEXT_PUBLIC_APP_URL: BASE,
    OPENAI_MODEL: "unused",
    OPENAI_EMBEDDING_MODEL: "unused",
    GMAIL_SYNC_ENABLED: "false",
    NEXT_TELEMETRY_DISABLED: "1",
  });
}

export function must(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit", ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed`);
}

export const compose = (...args) => must("docker", ["compose", "-f", "load/docker-compose.yml", ...args]);

export async function portFree(port) {
  await new Promise((resolve, reject) => {
    const probe = http.createServer().once("error", () => reject(new Error(`Port ${port} is in use.`)));
    probe.listen(port, () => probe.close(resolve));
  });
}

export async function databaseReady() {
  for (let i = 0; i < 60; i++) {
    const c = new pg.Client({ connectionString: DB });
    c.on("error", () => undefined);
    const up = await c.connect().then(() => true, () => false);
    await c.end().catch(() => undefined);
    // The container restarts Postgres once while setting up, so give it a moment.
    if (up) return wait(2000);
    await wait(1000);
  }
  throw new Error("The test database didn't start.");
}

/** Creates the tables and `count` users on the Student plan. Returns their sign-in cookies, in order. */
export async function addUsers(pool, count) {
  await migrate(drizzle(pool), { migrationsFolder: join(root, "drizzle") });
  const tokens = Array.from({ length: count }, () => randomBytes(24).toString("hex"));
  await pool.query(`insert into "user" (id, name, email, email_verified) select 'load-' || i, 'Load User ' || i, 'load' || i || '@example.test', true from generate_series(1, $1::int) i`, [count]);
  await pool.query(`insert into session (id, token, user_id, expires_at) select 'load-' || i, t, 'load-' || i, now() + interval '7 days' from unnest($1::text[]) with ordinality x(t, i)`, [tokens]);
  await pool.query(`insert into user_profiles (user_id, headline) select id, 'Developer' from "user"`);
  await pool.query(`insert into entitlements (user_id, plan, period_end) select id, 'student', now() + interval '30 days' from "user"`);
  return tokens.map((t) => `__Secure-better-auth.session_token=${encodeURIComponent(`${t}.${createHmac("sha256", SECRET).update(t).digest("base64")}`)}`);
}

export async function appReady(base, cookie, log) {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${base}/api/usage`, { headers: { Cookie: cookie } }).catch(() => null);
    if (res?.status === 200) return;
    await wait(1000);
  }
  throw new Error(`The app didn't answer a signed-in request.\n${log.join("")}`);
}
