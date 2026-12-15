import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { execFileSync } from "child_process";
import fs from "fs/promises";
import path from "path";
import ExcelJS from "exceljs";
import { eq } from "drizzle-orm";
import { setupTestEnv, resetTestDatabase } from "./helpers/test-env";
import { closeDb, getDb } from "@/db";
import { chapters, items, media, progress, titles, users } from "@/db/schema";
import { scanCourseFolder, scanSinglesFolder, commitImport } from "@/modules/import/scanner";
import { previewUsersExcel, commitUsersExcel } from "@/modules/admin/excel-users";

function makeTinyMp4(dest: string): void {
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=black:s=160x90:d=1",
      "-f",
      "lavfi",
      "-i",
      "anullsrc=r=44100:cl=mono",
      "-t",
      "1",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      dest,
    ],
    { stdio: "pipe" }
  );
}

describe("Increment 3: Folder Scanner/Importer & Excel Users", () => {
  const mediaRoot = "/tmp/streamcore_test_media_inc3";

  beforeEach(async () => {
    setupTestEnv({ MEDIA_ROOT: mediaRoot });
    await fs.rm(mediaRoot, { recursive: true, force: true });
    await fs.mkdir(path.join(mediaRoot, "courses", "sales", "1-مقدمات"), { recursive: true });
    await fs.mkdir(path.join(mediaRoot, "courses", "sales", "2-مذاکره"), { recursive: true });
    await fs.mkdir(path.join(mediaRoot, "singles"), { recursive: true });
    await resetTestDatabase();
  });

  afterAll(async () => {
    await fs.rm(mediaRoot, { recursive: true, force: true });
    await closeDb();
  });

  it("Acceptance 01 & 02 & 04: scans 10+5 course + single in natural order, preserves IDs/labels on rescan, and marks missing without deleting progress", async () => {
    const ch1 = path.join(mediaRoot, "courses", "sales", "1-مقدمات");
    const ch2 = path.join(mediaRoot, "courses", "sales", "2-مذاکره");
    for (let i = 1; i <= 10; i++) {
      makeTinyMp4(path.join(ch1, `${i}-قسمت-${i}.mp4`));
    }
    for (let i = 1; i <= 5; i++) {
      makeTinyMp4(path.join(ch2, `${i}-جلسه-${i}.mp4`));
    }
    makeTinyMp4(path.join(mediaRoot, "singles", "intro.mp4"));

    const db = getDb();
    const [course] = await db
      .insert(titles)
      .values({ slug: "sales", kind: "course", title: "اصول فروش", accessMode: "selected" })
      .returning();

    const scan1 = await scanCourseFolder(course.id);
    expect(scan1.entries.filter((e) => e.category === "new").length).toBe(15);
    // Natural order: 1, 2, ..., 10
    const ch1Entries = scan1.entries.filter((e) => e.chapterSort === 1);
    expect(ch1Entries.map((e) => e.sort)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    const commit1 = await commitImport(
      "course",
      course.id,
      scan1.entries.map((e) => e.previewId)
    );
    expect(commit1.imported).toBe(15);

    const singlesScan = await scanSinglesFolder();
    expect(singlesScan.entries.length).toBe(1);
    await commitImport("singles", undefined, [singlesScan.entries[0].previewId]);

    // Edit a label and rescan: no duplicates, label & IDs preserved, zero public drafts
    const dbItems = await db.select().from(items).where(eq(items.titleId, course.id));
    expect(dbItems.every((i) => i.publishedAt === null)).toBe(true);
    const firstItem = dbItems[0];
    await db.update(items).set({ label: "عنوان ویرایش‌شده" }).where(eq(items.id, firstItem.id));

    const scan2 = await scanCourseFolder(course.id);
    expect(scan2.entries.every((e) => e.category === "unchanged")).toBe(true);
    const [reloaded] = await db.select().from(items).where(eq(items.id, firstItem.id));
    expect(reloaded.label).toBe("عنوان ویرایش‌شده");

    // Add progress, then remove file -> marked unavailable, progress preserved
    const [u] = await db
      .insert(users)
      .values({ mobileE164: "+989120000001", username: "u1" })
      .returning();
    await db.insert(progress).values({ userId: u.id, itemId: firstItem.id, lastPositionMs: 500 });

    const [firstMedia] = await db.select().from(media).where(eq(media.id, firstItem.mediaId));
    await fs.rm(path.join(mediaRoot, firstMedia.relativePath));

    const scan3 = await scanCourseFolder(course.id);
    const missing = scan3.entries.filter((e) => e.category === "missing");
    expect(missing.length).toBe(1);
    await commitImport("course", course.id, [missing[0].previewId]);

    const [updatedMedia] = await db.select().from(media).where(eq(media.id, firstItem.mediaId));
    expect(updatedMedia.status).toBe("unavailable");
    const [prog] = await db.select().from(progress).where(eq(progress.itemId, firstItem.id));
    expect(prog.lastPositionMs).toBe(500);
  });

  it("Acceptance 03: skips partial/symlink and flags empty/broken MP4 as unsupported", async () => {
    const ch1 = path.join(mediaRoot, "courses", "sales", "1-مقدمات");
    await fs.writeFile(path.join(ch1, "01-partial.mp4.part"), "abc");
    await fs.writeFile(path.join(ch1, "02-empty.mp4"), "");
    await fs.writeFile(path.join(ch1, "03-broken.mp4"), "not a valid mp4");
    await fs.symlink("/etc/hosts", path.join(ch1, "04-symlink.mp4"));

    const db = getDb();
    const [course] = await db
      .insert(titles)
      .values({ slug: "sales", kind: "course", title: "اصول فروش" })
      .returning();

    const scan = await scanCourseFolder(course.id);
    expect(scan.entries.length).toBe(2); // empty + broken; partial & symlink skipped
    expect(scan.entries.every((e) => e.category === "unsupported")).toBe(true);
  });

  it("Acceptance 08: previews Excel with duplicate phones, Persian digits, blank fields, and invalid slugs", async () => {
    const db = getDb();
    await db.insert(titles).values({ slug: "valid-course", kind: "course", title: "Valid" });

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Users");
    ws.addRow(["mobile", "username", "first_name", "last_name", "content_slug"]);
    ws.addRow(["۰۹۱۲۳۴۵۶۷۸۹", "ali_1", "علی", "رضایی", "valid-course"]);
    ws.addRow(["09123456789", "ali_2", "علی", "دوم", "valid-course"]); // duplicate phone
    ws.addRow(["09129998877", "sara", "سارا", "محمدی", "unknown-slug"]); // unknown slug
    ws.addRow(["", "", "", "", ""]); // blank row skipped

    const buf = await wb.xlsx.writeBuffer();
    const preview = await previewUsersExcel(buf as ArrayBuffer);

    expect(preview.validCount).toBe(1);
    expect(preview.errorCount).toBe(2);

    const commit = await commitUsersExcel(preview.rows);
    expect(commit.created).toBe(1);
    expect(commit.granted).toBe(1);
  });
});
