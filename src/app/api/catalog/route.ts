import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, favorites, grants, items, media, plays, progress, settings, titles } from "@/db/schema";
import { canAccessTitle } from "@/modules/access/policy";
import { computeCoveragePercent, sumMergedRanges } from "@/modules/playback/accounting";
import { privateJson, requireAuth } from "@/lib/http";

export async function GET(request: Request) {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim().toLowerCase();

  const db = getDb();
  const allTitles = await db.select().from(titles).orderBy(desc(titles.publishedAt), desc(titles.createdAt));
  const userGrants = await db.select().from(grants).where(eq(grants.userId, auth.user.id));
  const grantSet = new Set(userGrants.map((g) => g.titleId));

  const accessible = allTitles.filter((t) => canAccessTitle(auth.user, t, grantSet.has(t.id)));
  const filtered = query
    ? accessible.filter((t) => t.title.toLowerCase().includes(query))
    : accessible;

  const userFavs = await db.select().from(favorites).where(eq(favorites.userId, auth.user.id));
  const favSet = new Set(userFavs.map((f) => f.titleId));

  const userProg = await db.select().from(progress).where(eq(progress.userId, auth.user.id));
  const progMap = new Map(userProg.map((p) => [p.itemId, p]));

  const allItems = await db
    .select({ item: items, media: media })
    .from(items)
    .innerJoin(media, eq(items.mediaId, media.id));

  const itemToTitle = new Map(allItems.map((r) => [r.item.id, r.item.titleId]));
  const statsByTitle = new Map<string, { itemCount: number; totalDurationMs: number; coveredMs: number; hasProgress: boolean }>();

  for (const row of allItems) {
    if (auth.user.role !== "admin" && !row.item.publishedAt) continue;
    const tid = row.item.titleId;
    const cur = statsByTitle.get(tid) ?? { itemCount: 0, totalDurationMs: 0, coveredMs: 0, hasProgress: false };
    cur.itemCount += 1;
    cur.totalDurationMs += row.media.durationMs;
    const p = progMap.get(row.item.id);
    if (p) {
      cur.hasProgress = true;
      cur.coveredMs += Math.min(sumMergedRanges(p.mergedRanges), row.media.durationMs);
    }
    statsByTitle.set(tid, cur);
  }

  const allPlays = await db.select({ itemId: plays.itemId }).from(plays);
  const playCounts = new Map<string, number>();
  for (const p of allPlays) {
    const tid = itemToTitle.get(p.itemId);
    if (tid) playCounts.set(tid, (playCounts.get(tid) ?? 0) + 1);
  }

  const enrich = (t: typeof allTitles[number]) => {
    const st = statsByTitle.get(t.id);
    return {
      ...t,
      itemCount: st?.itemCount ?? 0,
      totalDurationMs: st?.totalDurationMs ?? 0,
      coveragePct: st ? computeCoveragePercent(st.coveredMs, st.totalDurationMs) : 0,
      favorited: favSet.has(t.id),
    };
  };

  const enrichedFiltered = filtered.map(enrich);
  const mostViewed = [...enrichedFiltered]
    .filter((t) => (playCounts.get(t.id) ?? 0) > 0)
    .sort((a, b) => (playCounts.get(b.id) ?? 0) - (playCounts.get(a.id) ?? 0))
    .slice(0, 12);

  const allCats = await db.select().from(categories).orderBy(asc(categories.sort), asc(categories.name));
  const [siteSettings] = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
  const heroRaw = accessible.find((t) => t.id === siteSettings?.heroTitleId) ?? accessible[0] ?? null;

  return privateJson({
    brand: {
      brandName: siteSettings?.brandName ?? "StreamCore",
      logoKey: siteSettings?.logoKey ?? null,
    },
    heroTitle: heroRaw ? enrich(heroRaw) : null,
    continueWatching: enrichedFiltered.filter((t) => statsByTitle.get(t.id)?.hasProgress),
    favorites: enrichedFiltered.filter((t) => t.favorited),
    newest: enrichedFiltered.slice(0, 12),
    mostViewed,
    categories: allCats
      .map((c) => ({
        category: c,
        titles: enrichedFiltered.filter((t) => t.categoryId === c.id),
      }))
      .filter((g) => g.titles.length > 0),
    all: enrichedFiltered,
  });
}
