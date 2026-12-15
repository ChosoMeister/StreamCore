import ExcelJS from "exceljs";
import type { LearningReport } from "./learning";

/**
 * Guards against spreadsheet formula injection by prefixing leading =, +, -, @, \t, \r with '.
 */
export function sanitizeSpreadsheetCell(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

export async function buildReportsWorkbook(rows: LearningReport["rows"]): Promise<Buffer> {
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
    "Play Count", "Login count", "Last login (UTC)", "Estimated active minutes", "Active days",
    "Last presence (UTC)", "Completed items", "Total items", "Unique seconds", "Duration seconds",
    "First watched (UTC)", "Direct grants", "Username", "Account enabled", "Status",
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
      r.playCount, r.logins, r.lastLogin?.toISOString(), r.minutes, r.days, r.lastSeen?.toISOString(),
      r.completed, r.total, r.covered / 1000, r.duration / 1000, r.first?.toISOString(), r.assigned,
      sanitizeSpreadsheetCell(r.username), r.enabled, r.status,
    ]);
    // Explicitly format mobile cell as text
    row.getCell(1).numFmt = "@";
  }

  if (rows.some(r => r.details.length)) {
    const details = wb.addWorksheet("Videos");
    details.addRow(["Employee", "Course", "Chapter", "Video", "Lifetime coverage (%)",
      "Unique seconds", "Duration seconds", "Active seconds", "Plays", "Last watched (UTC)",
      "Resume seconds", "Available", "Access", "Direct grant"]);
    for (const r of rows) for (const e of r.details) {
      details.addRow([...[r.username, e.title, e.chapter ?? "", e.label].map(sanitizeSpreadsheetCell),
        e.pct, e.unique / 1000, e.duration / 1000, e.active / 1000, e.count, e.last?.toISOString(),
        e.position / 1000, e.available, e.access, e.granted]);
    }
  }
  for (const sheet of wb.worksheets) {
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.getRow(1).font = { bold: true };
    sheet.columns.forEach(col => { col.width = 26; });
  }
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}
