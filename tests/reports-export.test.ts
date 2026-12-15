import { describe, it, expect, beforeEach, afterAll } from "vitest";
import ExcelJS from "exceljs";
import { setupTestEnv, resetTestDatabase } from "./helpers/test-env";
import { closeDb, getDb } from "@/db";
import { items, media, plays, progress, titles, users } from "@/db/schema";
import {
  buildReportsWorkbook,
  generateReportRows,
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
      .values({ titleId: t.id, mediaId: m.id, label: "Ep 1", sort: 1 })
      .returning();

    await db.insert(plays).values({ userId: u.id, itemId: itRow.id, activeMs: 30000 });
    await db
      .insert(progress)
      .values({ userId: u.id, itemId: itRow.id, lastPositionMs: 30000, mergedRanges: [[0, 30000]] });

    const rows = await generateReportRows({ titleId: t.id });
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
});
