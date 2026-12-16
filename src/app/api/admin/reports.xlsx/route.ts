import { NextResponse } from "next/server";
import { z } from "zod";
import { getPool } from "@/db";
import { privateJson, requireAdmin, requireCsrf } from "@/lib/http";
import { filters } from "@/modules/reports/learning";
import { enqueue } from "@/modules/reports/jobs";

export async function POST(request: Request) {
  const error = requireCsrf(request);
  if (error) return error;
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const parsed = filters.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return privateJson({ error: "Invalid filters" }, 400);
  const id = await enqueue(auth.user.id, parsed.data);
  return id ? privateJson({ id }, 202) : privateJson({ error: "Export pending" }, 409);
}

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const params = new URL(request.url).searchParams;
  const job = z.string().uuid().safeParse(params.get("job"));
  if (!job.success) return privateJson({ error: "Missing job" }, 400);
  const download = params.has("download");
  const { rows: [row] } = await getPool().query(`
    SELECT status, CASE WHEN $3 THEN result END AS file FROM report_jobs
    WHERE id=$1 AND owner=$2 AND created>now()-interval '30 minutes'`,
    [job.data, auth.user.id, download]);
  if (!row) return privateJson({ error: "Not found" }, 404);
  if (!download || !row.file) return privateJson({ status: row.status });
  return new NextResponse(new Uint8Array(row.file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="streamcore-reports.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
