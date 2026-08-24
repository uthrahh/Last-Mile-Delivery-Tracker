import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";
import { env } from "../config/env";

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
});

pool.on("error", (err) => {
  // Idle client errors must not crash the process — log and let the pool
  // recover the connection on next checkout.
  // eslint-disable-next-line no-console
  console.error("Unexpected error on idle Postgres client", err);
});

export const db = drizzle(pool, { schema });

export type Database = typeof db;
