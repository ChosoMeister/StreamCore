import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { grants } from "@/db/schema";
import { privateJson, requireAdmin, requireCsrf } from "@/lib/http";

const grantSchema = z.object({
  userId: z.string().uuid(),
  titleId: z.string().uuid(),
});

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const url = new URL(request.url);
  const titleId = url.searchParams.get("titleId");
  const db = getDb();
  const rows = titleId
    ? await db.select().from(grants).where(eq(grants.titleId, titleId))
    : await db.select().from(grants);
  return privateJson({ grants: rows });
}

export async function POST(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = grantSchema.safeParse(body);
  if (!parsed.success) return privateJson({ error: "Invalid grant" }, 400);

  const db = getDb();
  await db.insert(grants).values(parsed.data).onConflictDoNothing();
  return privateJson({ ok: true }, 201);
}

export async function DELETE(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = grantSchema.safeParse(body);
  if (!parsed.success) return privateJson({ error: "Invalid grant" }, 400);

  const db = getDb();
  await db
    .delete(grants)
    .where(and(eq(grants.userId, parsed.data.userId), eq(grants.titleId, parsed.data.titleId)));
  return privateJson({ ok: true });
}
