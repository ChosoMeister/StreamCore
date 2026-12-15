import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb, getDb, getPool } from "@/db";
import { items, media, plays, progress, titles, users } from "@/db/schema";
import { POST } from "@/app/api/plays/[id]/progress/route";
import { getCurrentUser } from "@/modules/auth/session";
import { resetTestDatabase, setupTestEnv } from "./helpers/test-env";

vi.mock(import("@/modules/auth/session"), async (original) => ({
  ...await original(),
  getCurrentUser: vi.fn(),
}));

async function createPlays() {
  const db = getDb();
  const [user] = await db.insert(users).values({
    username: "viewer",
    mobileE164: "+989123456789",
  }).returning();
  const [title] = await db.insert(titles).values({
    slug: "video",
    kind: "single",
    title: "Video",
    accessMode: "all",
    publishedAt: new Date(),
  }).returning();
  const [file] = await db.insert(media).values({
    relativePath: "video.mp4",
    size: 100,
    mtime: 0,
    durationMs: 60_000,
  }).returning();
  const [item] = await db.insert(items).values({
    titleId: title.id,
    mediaId: file.id,
    label: "Video",
    publishedAt: new Date(),
  }).returning();
  vi.mocked(getCurrentUser).mockResolvedValue(user);

  return db.insert(plays).values([
    { userId: user.id, itemId: item.id },
    { userId: user.id, itemId: item.id },
  ]).returning();
}

function sendProgress(playId: string, start: number, end: number) {
  const origin = "http://localhost:3000";
  return POST(
    new Request(`${origin}/api/plays/${playId}/progress`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        seq: 1,
        positionMs: end,
        intervalStartMs: start,
        intervalEndMs: end,
        activeDeltaMs: end - start,
        playbackRate: 1,
      }),
    }),
    { params: Promise.resolve({ id: playId }) },
  );
}

async function waitForBlockedWrites(pattern: string) {
  await expect.poll(async () => {
    const { rows: [row] } = await getPool().query<{ count: number }>(
      "SELECT count(*)::int AS count FROM pg_stat_activity " +
      "WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE $1",
      [pattern],
    );
    return row.count;
  }, { timeout: 5000 }).toBeGreaterThanOrEqual(2);
}

describe("Concurrent playback progress", () => {
  beforeEach(async () => {
    setupTestEnv();
    await resetTestDatabase();
  });

  afterAll(closeDb);

  it("counts a duplicate heartbeat only once when both requests reach the same locked play", async () => {
    const [play] = await createPlays();
    const lock = await getPool().connect();
    await lock.query("BEGIN");
    let responses;
    try {
      await lock.query("SELECT id FROM plays WHERE id = $1 FOR UPDATE", [play.id]);
      const pending = Promise.allSettled([
        sendProgress(play.id, 0, 1000),
        sendProgress(play.id, 0, 1000),
      ]);
      await waitForBlockedWrites('update "plays"%');
      await lock.query("COMMIT");
      responses = await pending;
    } finally {
      await lock.query("ROLLBACK");
      lock.release();
    }

    expect(responses.map((result) => result.status === "fulfilled" && result.value.status).sort()).toEqual([200, 409]);
    const [saved] = await getDb().select().from(plays).where(eq(plays.id, play.id));
    expect(saved).toMatchObject({ lastSeq: 1, activeMs: 1000 });
  });

  it("merges overlapping first updates from two plays for the same viewer and item", async () => {
    const [first, second] = await createPlays();
    const lock = await getPool().connect();
    await lock.query("BEGIN");
    let responses;
    try {
      // Allow both requests to read the missing row before either can insert it.
      await lock.query("LOCK TABLE progress IN SHARE MODE");
      const pending = Promise.allSettled([
        sendProgress(first.id, 0, 2000),
        sendProgress(second.id, 1000, 3000),
      ]);
      await waitForBlockedWrites('insert into "progress"%');
      await lock.query("COMMIT");
      responses = await pending;
    } finally {
      await lock.query("ROLLBACK");
      lock.release();
    }

    expect(responses.map((result) => result.status === "fulfilled" && result.value.status)).toEqual([200, 200]);
    const rows = await getDb().select().from(progress);
    expect(rows).toHaveLength(1);
    expect(rows[0].mergedRanges).toEqual([[0, 3000]]);
  });
});
