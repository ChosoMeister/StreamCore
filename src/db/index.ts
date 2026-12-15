import { drizzle, NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { getConfig } from "../lib/config";

// Next bundles the App Router and Pages API separately in one Node process.
const processDb = globalThis as typeof globalThis & { streamCorePool?: Pool };
let dbInstance: { pool: Pool; db: DbClient } | undefined;

export function getPool(): Pool {
  if (!processDb.streamCorePool) {
    const config = getConfig();
    processDb.streamCorePool = new Pool({
      connectionString: config.DATABASE_URL,
      max: config.DB_POOL_MAX,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
      statement_timeout: 15000,
      lock_timeout: 5000,
    });
  }
  return processDb.streamCorePool;
}

export function getDb(): NodePgDatabase<typeof schema> {
  const pool = getPool();
  if (dbInstance?.pool !== pool) {
    dbInstance = { pool, db: drizzle(pool, { schema }) };
  }
  return dbInstance.db;
}

export async function closeDb(): Promise<void> {
  const pool = processDb.streamCorePool;
  if (pool) {
    delete processDb.streamCorePool;
    dbInstance = undefined;
    await pool.end();
  }
}

export type DbClient = NodePgDatabase<typeof schema>;
