import "dotenv/config";
import { lt, or } from "drizzle-orm";
import { closeDb, getDb } from "../src/db";
import { otpChallenges, rateLimits, sessions } from "../src/db/schema";

async function main() {
  const db = getDb();
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  await db.delete(otpChallenges).where(lt(otpChallenges.expiresAt, sevenDaysAgo));
  await db.delete(rateLimits).where(lt(rateLimits.windowStart, sevenDaysAgo));
  await db
    .delete(sessions)
    .where(or(lt(sessions.expiresAt, thirtyDaysAgo), lt(sessions.revokedAt, thirtyDaysAgo)));

  console.log("Expired OTP challenges, rate limits, and old sessions purged.");
  await closeDb();
}

main().catch((err) => {
  console.error("Purge failed:", err);
  process.exit(1);
});
