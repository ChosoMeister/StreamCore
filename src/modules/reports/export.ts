import ExcelJS from "exceljs";
import { and, eq, gte, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { items, media, plays, progress, titles, users } from "@/db/schema";
import { computeCoveragePercent, sumMergedRanges } from "@/modules/playback/accounting";

export interface ReportFilter {
  titleId?: string;
  userId?: string;
  from?: Date;
  to?: Date;
}

export interface ReportRow {
  userId: string;
  mobile: string;
  fullName: string;
  coursesWatched: number;
  itemsWatched: number;
  totalActiveMs: number;
  lifetimeCoveragePct: number;
  lastWatchedAt: Date | null;
  playCount: number;
}

/**
 * Guards against spreadsheet formula injection by prefixing leading =, +, -, @, \t, \r with '.
 */
export function sanitizeSpreadsheetCell(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

export async function generateReportRows(filter: ReportFilter): Promise<ReportRow[]> {
  const db = getDb();

  const conditions = [];
  if (filter.userId) conditions.push(eq(plays.userId, filter.userId));
  if (filter.from) conditions.push(gte(plays.startedAt, filter.from));
  if (filter.to) conditions.push(lte(plays.startedAt, filter.to));

  const playRows = await db
    .select({
      play: plays,
      item: items,
      title: titles,
    })
    .from(plays)
    .innerJoin(items, eq(plays.itemId, items.id))
    .innerJoin(titles, eq(items.titleId, titles.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined);

  const filteredPlays = filter.titleId
    ? playRows.filter((r) => r.title.id === filter.titleId)
    : playRows;

  const allUsers = await db.select().from(users);
  const userMap = new Map(allUsers.map((u) => [u.id, u]));

  const allProgress = await db.select().from(progress);
  const allItems = await db
    .select({ item: items, media: media })
    .from(items)
    .innerJoin(media, eq(items.mediaId, media.id));
  const itemDurationMap = new Map(allItems.map((r) => [r.item.id, r.media.durationMs]));

  const byUser = new Map<
    string,
    {
      courses: Set<string>;
      items: Set<string>;
      activeMs: number;
      lastAt: Date | null;
      playCount: number;
    }
  >();

  for (const r of filteredPlays) {
    let agg = byUser.get(r.play.userId);
    if (!agg) {
      agg = { courses: new Set(), items: new Set(), activeMs: 0, lastAt: null, playCount: 0 };
      byUser.set(r.play.userId, agg);
    }
    agg.courses.add(r.title.id);
    agg.items.add(r.item.id);
    agg.activeMs += r.play.activeMs;
    if (r.play.activeMs > 0) agg.playCount += 1;
    if (!agg.lastAt || r.play.lastAt > agg.lastAt) {
      agg.lastAt = r.play.lastAt;
    }
  }

  const rows: ReportRow[] = [];
  for (const [uid, agg] of byUser.entries()) {
    const u = userMap.get(uid);
    if (!u) continue;

    // Lifetime coverage across watched items
    const userProgs = allProgress.filter((p) => p.userId === uid);
    let coveredMs = 0;
    let totalDurMs = 0;
    for (const p of userProgs) {
      coveredMs += sumMergedRanges(p.mergedRanges);
      totalDurMs += itemDurationMap.get(p.itemId) ?? 0;
    }

    rows.push({
      userId: uid,
      mobile: u.mobileE164,
      fullName: `${u.firstName} ${u.lastName}`.trim() || u.username,
      coursesWatched: agg.courses.size,
      itemsWatched: agg.items.size,
      totalActiveMs: agg.activeMs,
      lifetimeCoveragePct: computeCoveragePercent(coveredMs, totalDurMs),
      lastWatchedAt: agg.lastAt,
      playCount: agg.playCount,
    });
  }

  return rows;
}

export async function buildReportsWorkbook(rows: ReportRow[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Reports");

  ws.addRow([
    "Mobile",
    "Full Name",
    "Courses Watched",
    "Items Watched",
    "Total Active Time (min)",
    "Lifetime Coverage (%)",
    "Last Watched (UTC)",
    "Play Count",
  ]);

  for (const r of rows) {
    const row = ws.addRow([
      sanitizeSpreadsheetCell(r.mobile),
      sanitizeSpreadsheetCell(r.fullName),
      r.coursesWatched,
      r.itemsWatched,
      Math.round((r.totalActiveMs / 60000) * 100) / 100,
      r.lifetimeCoveragePct,
      r.lastWatchedAt ? r.lastWatchedAt.toISOString() : "",
      r.playCount,
    ]);
    // Explicitly format mobile cell as text
    row.getCell(1).numFmt = "@";
  }

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}
