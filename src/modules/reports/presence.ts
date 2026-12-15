import { getPool } from "@/db";
import { getConfig } from "@/lib/config";

export async function recordPresence(userId: string) {
  await getPool().query(`
    INSERT INTO presence (user_id, day, last_minute)
    VALUES ($1, to_char(now() AT TIME ZONE $2, 'YYYY-MM-DD'), date_trunc('minute', now()))
    ON CONFLICT (user_id, day) DO UPDATE
    SET minutes = presence.minutes + 1, last_minute = excluded.last_minute
    WHERE presence.last_minute < excluded.last_minute
  `, [userId, getConfig().REPORT_TIMEZONE]);
}
