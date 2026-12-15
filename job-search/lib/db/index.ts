import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "../env";
import * as schema from "./schema";

export type DB = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __db?: DB; __pool?: Pool };

function create(): DB {
  const pool = new Pool({ connectionString: env().DATABASE_URL, max: 10 });
  globalForDb.__pool = pool;
  return drizzle(pool, { schema, casing: "snake_case" });
}

export const db: DB = new Proxy({} as DB, {
  get(_target, prop, receiver) {
    globalForDb.__db ??= create();
    return Reflect.get(globalForDb.__db, prop, receiver);
  },
});

export { schema };
