import { z } from "zod";
import { privateJson, requireAdmin, requireCsrf } from "@/lib/http";
import { commitUsersExcel, ExcelUserRow } from "@/modules/admin/excel-users";

const commitSchema = z.object({
  rows: z.array(
    z.object({
      rowNumber: z.number(),
      mobileRaw: z.string(),
      mobileE164: z.string().nullable(),
      username: z.string(),
      firstName: z.string(),
      lastName: z.string(),
      contentSlug: z.string(),
      status: z.enum(["valid", "error"]),
      errors: z.array(z.string()),
    })
  ),
});

export async function POST(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = commitSchema.safeParse(body);
  if (!parsed.success) return privateJson({ error: "Invalid rows payload" }, 400);

  const result = await commitUsersExcel(parsed.data.rows as ExcelUserRow[]);
  return privateJson(result);
}
