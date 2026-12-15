import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { items } from "@/db/schema";
import { privateJson, requireAdmin, requireCsrf } from "@/lib/http";

const patchItemSchema = z.object({
  id: z.string().uuid(),
  label: z.string().trim().min(1).max(160).optional(),
  sort: z.number().int().optional(),
  publish: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = patchItemSchema.safeParse(body);
  if (!parsed.success) return privateJson({ error: "Invalid item update" }, 400);

  const db = getDb();
  const updateValues: Partial<typeof items.$inferInsert> = {};
  if (parsed.data.label !== undefined) updateValues.label = parsed.data.label;
  if (parsed.data.sort !== undefined) updateValues.sort = parsed.data.sort;
  if (parsed.data.publish !== undefined) {
    updateValues.publishedAt = parsed.data.publish ? new Date() : null;
  }

  const [updated] = await db.update(items).set(updateValues).where(eq(items.id, parsed.data.id)).returning();
  if (!updated) return privateJson({ error: "Item not found" }, 404);
  return privateJson({ item: updated });
}
