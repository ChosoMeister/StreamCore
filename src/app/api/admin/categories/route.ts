import { z } from "zod";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, titles } from "@/db/schema";
import { privateJson, requireAdmin, requireCsrf } from "@/lib/http";

const categorySchema = z.object({
  name: z.string().trim().min(1).max(64),
  sort: z.number().int().default(0),
});

export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const db = getDb();
  const rows = await db.select().from(categories).orderBy(asc(categories.sort), asc(categories.name));
  return privateJson({ categories: rows });
}

export async function POST(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = categorySchema.safeParse(body);
  if (!parsed.success) return privateJson({ error: "Invalid category" }, 400);

  const db = getDb();
  const [created] = await db.insert(categories).values(parsed.data).returning();
  return privateJson({ category: created }, 201);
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
  const inUse = await db.select({ id: titles.id }).from(titles).where(eq(titles.categoryId, id)).limit(1);
  if (inUse.length > 0) {
    return privateJson({ error: "Category is in use by one or more titles" }, 409);
  }

  await db.delete(categories).where(eq(categories.id, id));
  return privateJson({ ok: true });
}
