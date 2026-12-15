import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { chapters, favorites, grants, items, media, progress, titles } from "@/db/schema";
import { canAccessTitle } from "@/modules/access/policy";
import { computeCoveragePercent, sumMergedRanges } from "@/modules/playback/accounting";
import { privateJson, requireAuth } from "@/lib/http";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  const { slug } = await context.params;
  const db = getDb();
  const [title] = await db.select().from(titles).where(eq(titles.slug, slug)).limit(1);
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

  const titleChapters = await db
    .select()
    .from(chapters)
    .where(eq(chapters.titleId, title.id))
    .orderBy(asc(chapters.sort));

  const rawItems = await db
    .select({ item: items, media: media })
    .from(items)
    .innerJoin(media, eq(items.mediaId, media.id))
    .where(eq(items.titleId, title.id))
    .orderBy(asc(items.sort));

  const visibleItems = rawItems.filter(
    (r) => auth.user.role === "admin" || r.item.publishedAt !== null
  );

  const userProg = await db
    .select()
    .from(progress)
    .where(eq(progress.userId, auth.user.id));
  const progMap = new Map(userProg.map((p) => [p.itemId, p]));

  let totalDurationMs = 0;
  let totalCoveredMs = 0;

  const enrichedItems = visibleItems.map((r) => {
    const p = progMap.get(r.item.id);
    const coveredMs = p ? sumMergedRanges(p.mergedRanges) : 0;
    const durationMs = r.media.durationMs;
    totalDurationMs += durationMs;
    totalCoveredMs += Math.min(coveredMs, durationMs);
    const coveragePct = computeCoveragePercent(coveredMs, durationMs);

    return {
      id: r.item.id,
      chapterId: r.item.chapterId,
      label: r.item.label,
      description: r.item.description,
      sort: r.item.sort,
      durationMs,
      available: r.media.status === "available",
      lastPositionMs: p?.lastPositionMs ?? 0,
      coveragePct,
      completed: coveragePct >= 90,
    };
  });

  const [fav] = await db
    .select({ id: favorites.id })
    .from(favorites)
    .where(and(eq(favorites.userId, auth.user.id), eq(favorites.titleId, title.id)))
    .limit(1);

  return privateJson({
    title,
    favorited: Boolean(fav),
    chapters: titleChapters,
    items: enrichedItems,
    totalDurationMs,
    courseCoveragePct: computeCoveragePercent(totalCoveredMs, totalDurationMs),
  });
}
