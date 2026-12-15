import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { grants, items, media, plays, progress, titles } from "@/db/schema";
import { canAccessTitle } from "@/modules/access/policy";
import { mergeIntervals } from "@/modules/playback/accounting";
import { privateJson, requireAuth, requireCsrf } from "@/lib/http";

const progressSchema = z.object({
  seq: z.number().int().positive(),
  positionMs: z.number().int().min(0),
  intervalStartMs: z.number().int().min(0),
  intervalEndMs: z.number().int().min(0),
  activeDeltaMs: z.number().int().min(0).max(60000),
  playbackRate: z.number().min(0.25).max(4),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  const { id: playId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = progressSchema.safeParse(body);
  if (!parsed.success) return privateJson({ error: "Invalid progress payload" }, 400);

  const db = getDb();
  const [playRow] = await db
    .select({ play: plays, item: items, title: titles, media: media })
    .from(plays)
    .innerJoin(items, eq(plays.itemId, items.id))
    .innerJoin(titles, eq(items.titleId, titles.id))
    .innerJoin(media, eq(items.mediaId, media.id))
    .where(and(eq(plays.id, playId), eq(plays.userId, auth.user.id)))
    .limit(1);

  if (!playRow) return privateJson({ error: "Not found" }, 404);

  let hasGrant = false;
  if (playRow.title.accessMode === "selected" && auth.user.role !== "admin") {
    const [g] = await db
      .select({ id: grants.id })
      .from(grants)
      .where(and(eq(grants.userId, auth.user.id), eq(grants.titleId, playRow.title.id)))
      .limit(1);
    hasGrant = Boolean(g);
  }
  if (!canAccessTitle(auth.user, playRow.title, hasGrant)) {
    return privateJson({ error: "Not found" }, 404);
  }

  // Reject duplicate or out-of-order sequence
  if (parsed.data.seq <= playRow.play.lastSeq) {
    return privateJson({ error: "Out-of-order sequence" }, 409);
  }

  const maxDuration = playRow.media.durationMs > 0 ? playRow.media.durationMs : 86400000;
  const clampedStart = Math.min(parsed.data.intervalStartMs, maxDuration);
  const clampedEnd = Math.min(parsed.data.intervalEndMs, maxDuration);

  await db.transaction(async (tx) => {
    await tx
      .update(plays)
      .set({
        lastSeq: parsed.data.seq,
        lastAt: new Date(),
        activeMs: sql`${plays.activeMs} + ${parsed.data.activeDeltaMs}`,
      })
      .where(eq(plays.id, playId));

    const [existingProg] = await tx
      .select()
      .from(progress)
      .where(and(eq(progress.userId, auth.user.id), eq(progress.itemId, playRow.item.id)))
      .limit(1);

    const nextRanges = mergeIntervals(
      existingProg?.mergedRanges ?? [],
      [clampedStart, clampedEnd]
    );

    if (existingProg) {
      await tx
        .update(progress)
        .set({
          lastPositionMs: Math.min(parsed.data.positionMs, maxDuration),
          mergedRanges: nextRanges,
          updatedAt: new Date(),
        })
        .where(eq(progress.id, existingProg.id));
    } else {
      await tx.insert(progress).values({
        userId: auth.user.id,
        itemId: playRow.item.id,
        lastPositionMs: Math.min(parsed.data.positionMs, maxDuration),
        mergedRanges: nextRanges,
      });
    }
  });

  return privateJson({ ok: true });
}
