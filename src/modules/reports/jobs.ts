import { getPool } from "@/db";
import { buildReportsWorkbook } from "./export";
import { filters, learningReport } from "./learning";

export async function enqueue(owner: string, params: unknown) {
  const result = await getPool().query(`
    INSERT INTO report_jobs(owner,filters) VALUES ($1,$2)
    ON CONFLICT DO NOTHING RETURNING id`, [owner, filters.parse(params)]);
  return result.rows[0]?.id as string | undefined;
}

export async function processExport() {
  const db = getPool();
  const { rows: [job] } = await db.query(`
    UPDATE report_jobs SET status='running',claimed=now()
    WHERE id=(SELECT id FROM report_jobs WHERE
      (status='queued' OR (status='running' AND claimed<now()-interval '5 minutes'))
      AND created>now()-interval '30 minutes'
      ORDER BY created LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING id, filters, claimed::text AS lease`);
  if (!job) return false;
  let buffer: Buffer | null = null;
  try {
    const report = await learningReport(filters.parse(job.filters));
    buffer = await buildReportsWorkbook(report.rows);
  } catch (error) {
    console.error("Report generation failed", job.id, error instanceof Error ? error.name : "unknown");
  }
  await db.query("UPDATE report_jobs SET status=$1,result=$2 WHERE id=$3 AND claimed=$4",
    [buffer ? "ready" : "failed", buffer, job.id, job.lease]);
  return true;
}
