import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "../env";
import * as schema from "./schema";

export type DB = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __pool?: Pool };
let instance: DB | undefined;

function create(): DB {
  globalForDb.__pool ??= new Pool({ connectionString: env().DATABASE_URL, max: 10 });
  return drizzle(globalForDb.__pool, { schema, casing: "snake_case" });
}

export const db: DB = new Proxy({} as DB, {
  get(_target, prop, receiver) {
    instance ??= create();
    return Reflect.get(instance, prop, receiver);
  },
});

export { schema };
