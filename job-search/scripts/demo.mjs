// Runs the full product on this computer, with the inbox and Job Alert Autopilot switched on: npm run dev:demo
// It uses its own local database. `npm run dev` shares the live one, and syncing inboxes there would touch real users.
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const SERVER = "postgresql://jobhunt:jobhunt@localhost:5433";
const DB_NAME = process.env.DEMO_DB ?? "joblessly_demo";
const DB = `${SERVER}/${DB_NAME}`;

const env = {
  ...process.env,
  DATABASE_URL: DB,
  REDIS_URL: "redis://localhost:6380/1",
  BETTER_AUTH_URL: "http://localhost:3000",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  INNGEST_DEV: "1",
  GMAIL_SYNC_ENABLED: "true",
  NEXT_PUBLIC_INBOX_ACCESS: "true",
};

if (!/^[a-z0-9_]+$/.test(DB_NAME)) throw new Error("DEMO_DB can only use a-z, 0-9 and _.");
if (spawnSync("docker", ["compose", "up", "-d"], { stdio: "inherit" }).status !== 0) {
  console.error("\nStart Docker Desktop first, then run this again.");
  process.exit(1);
}

async function createDatabase() {
  for (let i = 0; ; i++) {
    const client = new pg.Client({ connectionString: `${SERVER}/postgres` });
    try {
      await client.connect();
      const { rowCount } = await client.query("select 1 from pg_database where datname = $1", [DB_NAME]);
      if (!rowCount) await client.query(`create database ${DB_NAME}`);
      return;
    } catch (err) {
      if (i >= 30) throw err;
      await sleep(1000);
    } finally {
      await client.end().catch(() => undefined);
    }
  }
}

await createDatabase();
const pool = new pg.Pool({ connectionString: DB });
await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
await pool.end();
console.log(`\nDemo database ready: ${DB_NAME} on localhost. The live database is not used.\n`);

const run = (command) => spawn(command, { env, stdio: "inherit", shell: true });
const children = [run("npx next dev"), run("npx --yes inngest-cli@latest dev -u http://localhost:3000/api/inngest")];
const stop = () => children.forEach((c) => c.kill());
children.forEach((c) => c.on("exit", stop));
process.on("SIGINT", stop);
