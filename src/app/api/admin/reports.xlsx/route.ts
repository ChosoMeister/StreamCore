import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/http";
import { buildReportsWorkbook, generateReportRows } from "@/modules/reports/export";

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const url = new URL(request.url);
  const titleId = url.searchParams.get("titleId") || undefined;
  const userId = url.searchParams.get("userId") || undefined;
  const fromStr = url.searchParams.get("from");
  const toStr = url.searchParams.get("to");

  const rows = await generateReportRows({
    titleId,
    userId,
    from: fromStr ? new Date(fromStr) : undefined,
    to: toStr ? new Date(toStr) : undefined,
  });

  const buffer = await buildReportsWorkbook(rows);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="streamcore-reports.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
