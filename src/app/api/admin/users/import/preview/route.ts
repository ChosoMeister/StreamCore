import { privateJson, requireAdmin, requireCsrf } from "@/lib/http";
import { previewUsersExcel } from "@/modules/admin/excel-users";

export async function POST(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File)) {
    return privateJson({ error: "Excel file is required" }, 400);
  }
  if (file.size > 5 * 1024 * 1024) {
    return privateJson({ error: "File too large (max 5MB)" }, 400);
  }

  try {
    const buffer = await file.arrayBuffer();
    const preview = await previewUsersExcel(buffer);
    return privateJson(preview);
  } catch (err) {
    return privateJson({ error: err instanceof Error ? err.message : "Failed to parse Excel" }, 400);
  }
}
