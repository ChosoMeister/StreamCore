import { execFileSync } from "child_process";
import path from "path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { resetConfigCache } from "@/lib/config";
import { closeDb } from "@/db";

export const TEST_DB_URL = "postgresql://localhost:5432/streamcore_test";

export function setupTestEnv(overrides: Record<string, string> = {}): void {
  process.env.DATABASE_URL = TEST_DB_URL;
  process.env.APP_ORIGIN = "http://localhost:3000";
  (process.env as Record<string, string>).NODE_ENV = "test";
  process.env.MEDIA_ROOT = "/tmp/streamcore_test_media";
  process.env.BRAND_ASSETS_ROOT = "/tmp/streamcore_test_assets";
  process.env.SMS_PROVIDER = "fake";
  process.env.OTP_HMAC_SECRET = "test_otp_hmac_secret_32_bytes_long_1234";
  process.env.SESSION_SECRET = "test_session_secret_32_bytes_long_1234";
  process.env.REPORT_TIMEZONE = "Asia/Tehran";
  process.env.SMS_DAILY_BUDGET = "1000";
  for (const [k, v] of Object.entries(overrides)) {
    process.env[k] = v;
  }
  resetConfigCache();
}

export async function resetTestDatabase(): Promise<void> {
  await closeDb();
  execFileSync("psql", ["-d", "postgres", "-c", "DROP DATABASE IF EXISTS streamcore_test;"], {
    stdio: "pipe",
  });
  execFileSync("psql", ["-d", "postgres", "-c", "CREATE DATABASE streamcore_test;"], {
    stdio: "pipe",
  });
  const pool = new Pool({ connectionString: TEST_DB_URL });
  try {
    const db = drizzle(pool);
    await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "drizzle") });
  } finally {
    await pool.end();
  }
}
