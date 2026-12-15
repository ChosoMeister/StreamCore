import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { buildXAccelRedirectPath } from "@/modules/playback/xaccel";
import { setupTestEnv, resetTestDatabase } from "./helpers/test-env";
import { eq } from "drizzle-orm";
import { closeDb, getDb } from "@/db";
import { grants, items, media, titles, users } from "@/db/schema";
import { createSession, revokeSessionByToken } from "@/modules/auth/session";
import { loadPlaybackItem } from "@/modules/playback/access";

describe("Increment 2: Protected MP4 X-Accel-Redirect", () => {
  beforeEach(async () => {
    setupTestEnv();
    await resetTestDatabase();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("encodes Persian UTF-8 path segments once and rejects unsafe paths", () => {
    const valid = buildXAccelRedirectPath("courses/sales/01-مقدمات/01-معرفی.mp4");
    expect(valid).toBe(
      "/_private_media/courses/sales/" +
        encodeURIComponent("01-مقدمات") +
        "/" +
        encodeURIComponent("01-معرفی.mp4")
    );

    expect(buildXAccelRedirectPath("../etc/passwd")).toBeNull();
    expect(buildXAccelRedirectPath("/leading/slash.mp4")).toBeNull();
    expect(buildXAccelRedirectPath("courses\\windows\\path.mp4")).toBeNull();
    expect(buildXAccelRedirectPath("courses/bad\x00file.mp4")).toBeNull();
    expect(buildXAccelRedirectPath("")).toBeNull();
  });

  it("rechecks publication, media, grants and the session for every media lookup", async () => {
    const db = getDb();
    const [viewer] = await db.insert(users).values({
      username: "viewer",
      mobileE164: "+989123456789",
    }).returning();
    const [title] = await db.insert(titles).values({
      slug: "video", kind: "single", title: "Video", publishedAt: new Date(),
    }).returning();
    const [file] = await db.insert(media).values({
      relativePath: "video.mp4", size: 512, mtime: 0,
    }).returning();
    const [item] = await db.insert(items).values({
      titleId: title.id, mediaId: file.id, label: "Video", publishedAt: new Date(),
    }).returning();
    const { token } = await createSession(viewer.id);

    expect(await loadPlaybackItem(undefined, item.id)).toBeNull();
    expect(await loadPlaybackItem(token, item.id)).toEqual({ status: 404 });

    await db.insert(grants).values({ userId: viewer.id, titleId: title.id });
    const authorized = { status: 200, itemId: item.id, userId: viewer.id, relativePath: "video.mp4" };
    expect(await loadPlaybackItem(token, item.id)).toEqual(authorized);
    expect(await loadPlaybackItem(token, null)).toEqual({ status: 404 });

    await db.update(items).set({ publishedAt: null }).where(eq(items.id, item.id));
    expect(await loadPlaybackItem(token, item.id)).toEqual({ status: 404 });
    await db.update(items).set({ publishedAt: new Date() }).where(eq(items.id, item.id));

    await db.update(media).set({ status: "unavailable" }).where(eq(media.id, file.id));
    expect(await loadPlaybackItem(token, item.id)).toEqual({ status: 404 });
    await db.update(media).set({ status: "available" }).where(eq(media.id, file.id));

    await db.delete(grants).where(eq(grants.userId, viewer.id));
    expect(await loadPlaybackItem(token, item.id)).toEqual({ status: 404 });
    await db.insert(grants).values({ userId: viewer.id, titleId: title.id });
    await revokeSessionByToken(token);
    expect(await loadPlaybackItem(token, item.id)).toBeNull();
  });
});
