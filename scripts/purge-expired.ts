import { lt } from "drizzle-orm";
import { closeDb, getDb } from "../src/db";
import { otpChallenges, rateLimits } from "../src/db/schema";

async function main() {
  const db = getDb();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  await db.delete(otpChallenges).where(lt(otpChallenges.expiresAt, sevenDaysAgo));
  await db.delete(rateLimits).where(lt(rateLimits.windowStart, sevenDaysAgo));

  // Note: `sessions` rows are intentionally retained because learning reports
  // currently derive historical login counts from `sessions`.

  console.log("Expired OTP challenges and rate limits purged.");
  await closeDb();
}

main().catch((err) => {
  console.error("Purge failed:", err);
  process.exit(1);
});
