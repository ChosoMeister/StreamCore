import { z } from "zod";
import { and, eq, lt, sql } from "drizzle-orm";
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
    .select({ play: plays, item: items, title: titles, media: media, grantId: grants.id })
    .from(plays)
    .innerJoin(items, eq(plays.itemId, items.id))
    .innerJoin(titles, eq(items.titleId, titles.id))
    .innerJoin(media, eq(items.mediaId, media.id))
    .leftJoin(grants, and(eq(grants.titleId, titles.id), eq(grants.userId, auth.user.id)))
    .where(and(eq(plays.id, playId), eq(plays.userId, auth.user.id)))
    .limit(1);

  if (!playRow) return privateJson({ error: "Not found" }, 404);

  const hasGrant = Boolean(playRow.grantId);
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

  const applied = await db.transaction(async (tx) => {
    const [updatedPlay] = await tx
      .update(plays)
      .set({
        lastSeq: parsed.data.seq,
        lastAt: new Date(),
        activeMs: sql`${plays.activeMs} + ${parsed.data.activeDeltaMs}`,
      })
      .where(and(eq(plays.id, playId), lt(plays.lastSeq, parsed.data.seq)))
      .returning({ id: plays.id });

    if (!updatedPlay) return false;

    const userId = auth.user.id;
    const itemId = playRow.item.id;
    const position = Math.min(parsed.data.positionMs, maxDuration);
    const interval: [number, number] = [clampedStart, clampedEnd];
    const readProgressForUpdate = async () => {
      const [row] = await tx
        .select()
        .from(progress)
        .where(and(eq(progress.userId, userId), eq(progress.itemId, itemId)))
        .for("update")
        .limit(1);
      return row;
    };

    let existing = await readProgressForUpdate();
    if (!existing) {
      const [created] = await tx.insert(progress).values({
        userId,
        itemId,
        lastPositionMs: position,
        mergedRanges: mergeIntervals([], interval),
      }).onConflictDoNothing({ target: [progress.userId, progress.itemId] })
        .returning({ id: progress.id });

      if (created) return true;
      // A different play for the same viewer created the row while we were waiting.
      existing = await readProgressForUpdate();
      if (!existing) throw new Error("Progress row disappeared during update");
    }

    await tx.update(progress).set({
      lastPositionMs: position,
      mergedRanges: mergeIntervals(existing.mergedRanges, interval),
      updatedAt: new Date(),
    }).where(eq(progress.id, existing.id));

    return true;
  });

  return applied
    ? privateJson({ ok: true })
    : privateJson({ error: "Out-of-order sequence" }, 409);
}
