import { getPool } from "@/db";
import { getConfig } from "@/lib/config";
import { hashSessionToken } from "@/modules/auth/session-token";

export async function recordPresence(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  // Validate and write in one round trip. A duplicate minute is still authenticated.
  const result = await getPool().query(`
    WITH authenticated AS (
      SELECT s.user_id FROM sessions s JOIN users u ON u.id=s.user_id
      WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>now() AND u.active
    ), recorded AS (
      INSERT INTO presence (user_id, day, last_minute)
      SELECT user_id, to_char(now() AT TIME ZONE $2, 'YYYY-MM-DD'), date_trunc('minute', now())
      FROM authenticated
      ON CONFLICT (user_id, day) DO UPDATE
      SET minutes = presence.minutes + 1, last_minute = excluded.last_minute
      WHERE presence.last_minute < excluded.last_minute
    )
    SELECT 1 FROM authenticated
  `, [hashSessionToken(token), getConfig().REPORT_TIMEZONE]);
  return result.rowCount === 1;
}
