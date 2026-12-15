import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { favorites, grants, titles } from "@/db/schema";
import { canAccessTitle } from "@/modules/access/policy";
import { privateJson, requireAuth, requireCsrf } from "@/lib/http";

export async function PUT(
  request: Request,
  context: { params: Promise<{ titleId: string }> }
) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  const { titleId } = await context.params;
  const db = getDb();
  const [title] = await db.select().from(titles).where(eq(titles.id, titleId)).limit(1);
  if (!title) return privateJson({ error: "Not found" }, 404);

  let hasGrant = false;
  if (title.accessMode === "selected" && auth.user.role !== "admin") {
    const [g] = await db
      .select({ id: grants.id })
      .from(grants)
      .where(and(eq(grants.userId, auth.user.id), eq(grants.titleId, title.id)))
      .limit(1);
    hasGrant = Boolean(g);
  }
  if (!canAccessTitle(auth.user, title, hasGrant)) {
    return privateJson({ error: "Not found" }, 404);
  }

  const [existing] = await db
    .select()
    .from(favorites)
    .where(and(eq(favorites.userId, auth.user.id), eq(favorites.titleId, title.id)))
    .limit(1);

  if (existing) {
    await db.delete(favorites).where(eq(favorites.id, existing.id));
    return privateJson({ favorited: false });
  } else {
    await db.insert(favorites).values({ userId: auth.user.id, titleId: title.id });
    return privateJson({ favorited: true });
  }
}
