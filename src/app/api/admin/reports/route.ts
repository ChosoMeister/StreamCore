import { privateJson, requireAdmin } from "@/lib/http";
import { generateReportRows } from "@/modules/reports/export";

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

  return privateJson({ rows });
}
