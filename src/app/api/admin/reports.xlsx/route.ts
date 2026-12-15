import { privateJson, requireAdmin } from "@/lib/http";
import { filters, learningReport } from "@/modules/reports/learning";
import { NextResponse } from "next/server";
import { buildReportsWorkbook } from "@/modules/reports/export";

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const parsed = filters.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return privateJson({ error: "Invalid filters" }, 400);
  const report = await learningReport(parsed.data);
  const buffer = await buildReportsWorkbook(report.rows);
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="streamcore-reports.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
