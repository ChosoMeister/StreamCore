import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { grants, items, media, plays, titles } from "@/db/schema";
import { canAccessTitle } from "@/modules/access/policy";
import { privateJson, requireAuth, requireCsrf } from "@/lib/http";

const startPlaySchema = z.object({
  itemId: z.string().uuid(),
});

export async function POST(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = startPlaySchema.safeParse(body);
  if (!parsed.success) return privateJson({ error: "Invalid itemId" }, 400);

  const db = getDb();
  const [row] = await db
    .select({ item: items, title: titles, media: media })
    .from(items)
    .innerJoin(titles, eq(items.titleId, titles.id))
    .innerJoin(media, eq(items.mediaId, media.id))
    .where(eq(items.id, parsed.data.itemId))
    .limit(1);

  if (!row || row.media.status !== "available") {
    return privateJson({ error: "Not found" }, 404);
  }
  if (auth.user.role !== "admin" && !row.item.publishedAt) {
    return privateJson({ error: "Not found" }, 404);
  }

  let hasGrant = false;
  if (row.title.accessMode === "selected" && auth.user.role !== "admin") {
    const [g] = await db
      .select({ id: grants.id })
      .from(grants)
      .where(and(eq(grants.userId, auth.user.id), eq(grants.titleId, row.title.id)))
      .limit(1);
    hasGrant = Boolean(g);
  }

  if (!canAccessTitle(auth.user, row.title, hasGrant)) {
    return privateJson({ error: "Not found" }, 404);
  }

  const [play] = await db
    .insert(plays)
    .values({
      userId: auth.user.id,
      itemId: row.item.id,
      lastSeq: 0,
      activeMs: 0,
    })
    .returning();

  return privateJson({ playId: play.id }, 201);
}
