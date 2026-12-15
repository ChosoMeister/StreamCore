import { z } from "zod";
import { privateJson, requireAdmin, requireCsrf } from "@/lib/http";
import { commitImport } from "@/modules/import/scanner";

const importSchema = z.object({
  mode: z.enum(["course", "singles"]),
  titleId: z.string().uuid().optional(),
  selectedPreviewIds: z.array(z.string().min(1)).min(1),
});

export async function POST(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = importSchema.safeParse(body);
  if (!parsed.success) {
    return privateJson({ error: "Invalid import request" }, 400);
  }

  if (parsed.data.mode === "course" && !parsed.data.titleId) {
    return privateJson({ error: "titleId is required for course import" }, 400);
  }

  try {
    const result = await commitImport(
      parsed.data.mode,
      parsed.data.titleId,
      parsed.data.selectedPreviewIds
    );
    return privateJson(result);
  } catch (err) {
    return privateJson(
      { error: err instanceof Error ? err.message : "Import failed" },
      400
    );
  }
}
