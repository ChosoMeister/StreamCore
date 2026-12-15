import { z } from "zod";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { titles, items, media } from "@/db/schema";
import { privateJson, requireAdmin, requireCsrf } from "@/lib/http";

const createTitleSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/, "Slug must be alphanumeric with hyphens or underscores"),
  kind: z.enum(["course", "single"]),
  categoryId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(120),
  description: z.string().max(2000).optional().default(""),
  accessMode: z.enum(["all", "admin_approved", "selected"]).default("selected"),
});

export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const db = getDb();
  const rows = await db.select().from(titles).orderBy(desc(titles.createdAt));
  return privateJson({ titles: rows });
}

export async function POST(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createTitleSchema.safeParse(body);
  if (!parsed.success) return privateJson({ error: "Invalid title data" }, 400);

  const db = getDb();
  const [existing] = await db.select({ id: titles.id }).from(titles).where(eq(titles.slug, parsed.data.slug)).limit(1);
  if (existing) return privateJson({ error: "Slug already exists" }, 409);

  const [created] = await db.insert(titles).values(parsed.data).returning();
  return privateJson({ title: created }, 201);
}

const patchTitleSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(2000).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  accessMode: z.enum(["all", "admin_approved", "selected"]).optional(),
  coverKey: z.string().nullable().optional(),
  publish: z.boolean().optional(),
  publishItems: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = patchTitleSchema.safeParse(body);
  if (!parsed.success) return privateJson({ error: "Invalid update data" }, 400);

  const db = getDb();
  const [existing] = await db.select().from(titles).where(eq(titles.id, parsed.data.id)).limit(1);
  if (!existing) return privateJson({ error: "Title not found" }, 404);

  if (parsed.data.publish === true) {
    const titleItems = await db.select().from(items).where(eq(items.titleId, existing.id));
    if (existing.kind === "single") {
      if (titleItems.length !== 1 || titleItems[0].chapterId !== null) {
        return privateJson({ error: "Single must have exactly one item and no chapter" }, 400);
      }
    } else if (titleItems.length === 0) {
      return privateJson({ error: "Course must have at least one item before publishing" }, 400);
    }
  }

  const updateValues: Partial<typeof titles.$inferInsert> = {};
  if (parsed.data.title !== undefined) updateValues.title = parsed.data.title;
  if (parsed.data.description !== undefined) updateValues.description = parsed.data.description;
  if (parsed.data.categoryId !== undefined) updateValues.categoryId = parsed.data.categoryId;
  if (parsed.data.accessMode !== undefined) updateValues.accessMode = parsed.data.accessMode;
  if (parsed.data.coverKey !== undefined) updateValues.coverKey = parsed.data.coverKey;
  if (parsed.data.publish !== undefined) {
    updateValues.publishedAt = parsed.data.publish ? new Date() : null;
    if (parsed.data.publish && (existing.kind === "single" || parsed.data.publishItems)) {
      await db.update(items).set({ publishedAt: new Date() }).where(eq(items.titleId, existing.id));
    }
  }

  const [updated] = await db.update(titles).set(updateValues).where(eq(titles.id, existing.id)).returning();
  return privateJson({ title: updated });
}

export async function DELETE(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) return privateJson({ error: "Missing id" }, 400);

  const db = getDb();
  await db.transaction(async (tx) => {
    const titleItems = await tx
      .select({ mediaId: items.mediaId })
      .from(items)
      .where(eq(items.titleId, id));
    const mediaIds = titleItems.map((r) => r.mediaId);

    await tx.delete(titles).where(eq(titles.id, id));
    if (mediaIds.length > 0) {
      await tx.delete(media).where(inArray(media.id, mediaIds));
    }
  });

  return privateJson({ ok: true });
}
