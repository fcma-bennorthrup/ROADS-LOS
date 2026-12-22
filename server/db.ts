import { drizzle } from "drizzle-orm/node-postgres";
import { createPool } from "./create-pool";
import * as schema from "@shared/schema";


if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = createPool();
export const db = drizzle(pool, { schema });
