import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { rollupDays } from "@/modules/reports/rollup";
import { enqueue, processExport } from "@/modules/reports/jobs";
import { filters, learningReport, reportPage } from "@/modules/reports/learning";
import { hashSessionToken } from "@/modules/auth/session-token";
import { recordPresence } from "@/modules/reports/presence";
import ExcelJS from "exceljs";
import { setupTestEnv, resetTestDatabase } from "./helpers/test-env";
import { closeDb, getDb } from "@/db";
import { reportJobs, grants, sessions, items, media, plays, progress, titles, users } from "@/db/schema";
import {
  buildReportsWorkbook,

  sanitizeSpreadsheetCell,
} from "@/modules/reports/export";

describe("Increment 5: Reports & XLSX Export", () => {
  beforeEach(async () => {
    setupTestEnv();
    await resetTestDatabase();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("Acceptance 14: exports filtered reports with leading-zero mobile as text and neutralizes formula-like names", async () => {
    expect(sanitizeSpreadsheetCell("=CMD()")).toBe("'=CMD()");
    expect(sanitizeSpreadsheetCell("+1+1")).toBe("'+1+1");
    expect(sanitizeSpreadsheetCell("-1")).toBe("'-1");
    expect(sanitizeSpreadsheetCell("@SUM(A1)")).toBe("'@SUM(A1)");

    const db = getDb();
    const [u] = await db
      .insert(users)
      .values({
        mobileE164: "+989120001234",
        username: "formula_user",
        firstName: "=HYPERLINK(\"http://evil\")",
        lastName: "Test",
      })
      .returning();

    const [t] = await db
      .insert(titles)
      .values({ slug: "rep-course", kind: "course", title: "Report Course" })
      .returning();
    const [m] = await db
      .insert(media)
      .values({
        relativePath: "courses/rep-course/01/01.mp4",
        size: 1000,
        mtime: 1000,
        durationMs: 100000,
        status: "available",
      })
      .returning();
    const [itRow] = await db
      .insert(items)
      .values({ titleId: t.id, mediaId: m.id, label: "Ep 1", publishedAt: new Date(), sort: 1 })
      .returning();

    await db.insert(plays).values({ userId: u.id, itemId: itRow.id, activeMs: 30000 });
    await db
      .insert(progress)
      .values({ userId: u.id, itemId: itRow.id, lastPositionMs: 30000, mergedRanges: [[0, 30000]] });

    const { rows } = await learningReport({ titleId: t.id });
    expect(rows.length).toBe(1);
    expect(rows[0].lifetimeCoveragePct).toBe(30);

    const buf = await buildReportsWorkbook(rows);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    const dataRow = ws.getRow(2);
    expect(dataRow.getCell(1).numFmt).toBe("@");
    expect(String(dataRow.getCell(2).value)).toBe("'=HYPERLINK(\"http://evil\") Test");
  });
  it("separates course coverage, replays, local-day activity and unstarted grants", async () => {
    const db = getDb();
    const [u, waiting] = await db.insert(users).values([
      { username: "learner", mobileE164: "+989120000001" },
      { username: "waiting", mobileE164: "+989120000002" },
      { username: "excluded", mobileE164: "+989120000003" },
    ]).returning();
    const [course] = await db.insert(titles).values({
      title: "Training", slug: "training", kind: "course", publishedAt: new Date(),
    }).returning();
    await db.insert(grants).values([u, waiting].map(p => ({ titleId: course.id, userId: p.id })));
    const files = await db.insert(media).values([100000, 300000, 900000].map((durationMs, i) => ({
      relativePath: i + ".mp4", size: 10, mtime: 0, durationMs,
    }))).returning();
    const [episode] = await db.insert(items).values(files.map((file, i) => ({
      titleId: course.id, mediaId: file.id, label: "=Video" + i, sort: i, publishedAt: i < 2 ? new Date() : null,
    }))).returning();
    const ids = { userId: u.id, itemId: episode.id };
    await db.insert(progress).values({ ...ids, mergedRanges: [[0, 90000]] });
    const start = new Date("2026-02-10T20:29:59Z");
    await db.insert(plays).values([start, start, new Date(+start + 1000)].map(startedAt => ({
      ...ids, activeMs: 60000, startedAt, lastAt: startedAt,
    })));
    await db.insert(sessions).values({ userId: u.id, createdAt: start, expiresAt: new Date(Date.now() + 60000), tokenHash: hashSessionToken("abc") });
    const filter = { titleId: course.id, from: "2026-02-10", to: "2026-02-10" };
    const report = await learningReport(filter);
    expect(report.rows).toHaveLength(2);
    const page = reportPage(report, 1, 1);
    expect(page.rows).toEqual([report.rows[1]]);
    expect(page.summary).toMatchObject({ total: 2, started: 1, waiting: 1, totalActiveMs: 120000 });
    while (await rollupDays()) { /* catch up historical fixture */ }
    expect(await learningReport(filter)).toEqual(report);
    await db.insert(plays).values({ ...ids, startedAt: start, lastAt: start, activeMs: 400 });
    expect((await learningReport(filter)).rows.find(r => r.userId === u.id)?.totalActiveMs).toBe(120400);
    await rollupDays();
    expect((await learningReport(filter)).rows.find(r => r.userId === u.id)?.playCount).toBe(3);
    const job = await enqueue(u.id, filter);
    expect(job).toBeTruthy();
    expect(await enqueue(u.id, filter)).toBeUndefined();
    expect(await processExport()).toBe(true);
    const [output] = await db.select().from(reportJobs);
    expect(output.status).toBe("ready");
    expect(output.result?.subarray(0, 2).toString()).toBe("PK");
    expect(report.rows.find(r => r.userId === u.id)).toMatchObject({
      lifetimeCoveragePct: 22.5, completed: 1, total: 2, playCount: 2, totalActiveMs: 120000, logins: 1,
    });
    expect((await learningReport({ ...filter, status: "waiting" })).rows[0].userId).toBe(waiting.id);
    expect(await recordPresence("invalid")).toBe(false);
    expect(await Promise.all([recordPresence("abc"), recordPresence("abc")])).toEqual([true, true]);
    await db.update(sessions).set({ revokedAt: new Date() });
    expect(await recordPresence("abc")).toBe(false);
    const search = await learningReport({ ...filter, q: "۰۹۱۲۰۰۰۰۰۰۱" });
    expect(search.rows).toMatchObject([{ userId: u.id, lifetimeCoveragePct: 22.5, playCount: 3 }]);
    const { rows } = await learningReport({ titleId: course.id, ...ids });
    expect(rows[0]).toMatchObject({ minutes: 1, days: 1, status: "complete", playCount: 4 });
    expect(rows[0].details[0].pct).toBe(90);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await buildReportsWorkbook(rows) as unknown as ArrayBuffer);
    expect(wb.worksheets[1].getCell("D2").value).toBe("'=Video0");
    expect(filters.safeParse({ from: "2026-02-30" }).success).toBe(false);
    expect(filters.safeParse({ ...filter, to: "2026-01-01" }).success).toBe(false);
  });
});
