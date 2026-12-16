import { getPool } from "@/db";
import { getConfig } from "@/lib/config";

// Advance by at most one week per transaction. The reader sees either the
// previous boundary or the new rows and boundary together, never a partial day.
export async function rollupDays() {
  const db = await getPool().connect();
  const zone = getConfig().REPORT_TIMEZONE;
  try {
    await db.query("BEGIN");
    await db.query("SELECT pg_advisory_xact_lock(80411237)");
    const reset = await db.query("DELETE FROM rollup_state WHERE id=1 AND zone<>$1", [zone]);
    if (reset.rowCount) await db.query("DELETE FROM daily_plays");
    const { rows: [range] } = await db.query(`
      WITH bounds AS (
        SELECT coalesce((SELECT cutoff FROM rollup_state WHERE id=1 AND zone=$1),
          date_trunc('day', (SELECT min(started_at) FROM plays), $1)) lo,
          date_trunc('day', now()-interval '48 hours', $1) stop
      )
      SELECT lo, least(stop, ((lo AT TIME ZONE $1) + interval '7 days') AT TIME ZONE $1) hi,
        stop FROM bounds WHERE lo < stop`, [zone]);
    if (range) {
      await db.query("DELETE FROM daily_plays WHERE day >= $1 AND day < $2", [range.lo, range.hi]);
      await db.query(`
        INSERT INTO daily_plays(day,user_id,item_id,active_ms,plays,first_at,last_at)
        SELECT date_trunc('day', started_at, $1),user_id,item_id,sum(active_ms),count(*),min(started_at),max(last_at)
        FROM plays WHERE started_at >= $2 AND started_at < $3 AND active_ms>0
        GROUP BY 1,2,3`, [zone,range.lo,range.hi]);
      await db.query(`
        INSERT INTO rollup_state VALUES(1,$1,$2)
        ON CONFLICT(id) DO UPDATE SET zone=excluded.zone,cutoff=excluded.cutoff`, [zone,range.hi]);
    }
    await db.query("COMMIT");
    return Boolean(range && range.hi < range.stop);
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
