import { z } from "zod";
import { privateJson, requireAdmin, requireCsrf } from "@/lib/http";
import { scanCourseFolder, scanSinglesFolder } from "@/modules/import/scanner";

const scanSchema = z.object({
  mode: z.enum(["course", "singles"]),
  titleId: z.string().uuid().optional(),
});

export async function POST(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = scanSchema.safeParse(body);
  if (!parsed.success) {
    return privateJson({ error: "Invalid scan request" }, 400);
  }

  if (parsed.data.mode === "course" && !parsed.data.titleId) {
    return privateJson({ error: "titleId is required for course scan" }, 400);
  }

  try {
    const result =
      parsed.data.mode === "course"
        ? await scanCourseFolder(parsed.data.titleId!)
        : await scanSinglesFolder();
    return privateJson(result);
  } catch (err) {
    return privateJson(
      { error: err instanceof Error ? err.message : "Scan failed" },
      400
    );
  }
}
