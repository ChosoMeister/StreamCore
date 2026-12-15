import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { grants, items, media, sessions, titles, users } from "@/db/schema";
import { canAccessTitle } from "@/modules/access/policy";
import { hashSessionToken } from "@/modules/auth/session-token";

export async function loadPlaybackItem(token: string | undefined, itemId: string | null) {
  if (!token) return null;

  // The session is the outer row so we can distinguish no session from inaccessible media.
  const [row] = await getDb().select({
    viewer: { id: users.id, role: users.role, active: users.active, adminApproved: users.adminApproved },
    item: { id: items.id, publishedAt: items.publishedAt },
    title: { accessMode: titles.accessMode, publishedAt: titles.publishedAt },
    file: { relativePath: media.relativePath, status: media.status },
    grantId: grants.id,
  }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(items, itemId ? eq(items.id, itemId) : sql`false`)
    .leftJoin(titles, eq(titles.id, items.titleId))
    .leftJoin(media, eq(media.id, items.mediaId))
    .leftJoin(grants, and(eq(grants.titleId, items.titleId), eq(grants.userId, users.id)))
    .where(and(
      eq(sessions.tokenHash, hashSessionToken(token)),
      isNull(sessions.revokedAt),
      gt(sessions.expiresAt, new Date()),
      eq(users.active, true),
    )).limit(1);

  if (!row) return null;
  if (!row.item || !row.title || row.file?.status !== "available"
    || (row.viewer.role !== "admin" && !row.item.publishedAt)
    || !canAccessTitle(row.viewer, row.title, Boolean(row.grantId))) {
    return { status: 404 } as const;
  }

  return {
    status: 200,
    userId: row.viewer.id,
    itemId: row.item.id,
    relativePath: row.file.relativePath,
  } as const;
}
