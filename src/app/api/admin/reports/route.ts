import { privateJson, requireAdmin } from "@/lib/http";
import { filters, learningReport, reportPage } from "@/modules/reports/learning";

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const parsed = filters.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return privateJson({ error: "Invalid filters" }, 400);
  const page = Number(new URL(request.url).searchParams.get("page") ?? 0);
  if (!Number.isSafeInteger(page) || page < 0) return privateJson({ error: "Invalid page" }, 400);
  const report = await learningReport(parsed.data);
  return privateJson(reportPage(report, page));
}
