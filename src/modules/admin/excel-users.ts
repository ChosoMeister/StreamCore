import ExcelJS from "exceljs";
import { eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { grants, titles, users } from "@/db/schema";
import { normalizeIranMobile } from "@/modules/auth/mobile";

export interface ExcelUserRow {
  rowNumber: number;
  mobileRaw: string;
  mobileE164: string | null;
  username: string;
  firstName: string;
  lastName: string;
  contentSlug: string;
  status: "valid" | "error";
  errors: string[];
}

export interface ExcelPreviewResult {
  rows: ExcelUserRow[];
  validCount: number;
  errorCount: number;
}

function cellToText(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "object" && "text" in val) return String(val.text ?? "").trim();
  if (typeof val === "object" && "result" in val) return String(val.result ?? "").trim();
  return String(val).trim();
}

export async function previewUsersExcel(buffer: ArrayBuffer): Promise<ExcelPreviewResult> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) {
    throw new Error("Workbook has no worksheets");
  }

  const headerRow = ws.getRow(1);
  const colMap = new Map<string, number>();
  headerRow.eachCell((cell, colNumber) => {
    const key = cellToText(cell.value).toLowerCase();
    if (key) colMap.set(key, colNumber);
  });

  if (!colMap.has("mobile")) {
    throw new Error("Missing required column: mobile");
  }

  const db = getDb();
  const existingUsers = await db.select().from(users);
  const existingUsernames = new Map(existingUsers.map((u) => [u.username.toLowerCase(), u.mobileE164]));
  const allTitles = await db.select({ id: titles.id, slug: titles.slug }).from(titles);
  const slugSet = new Set(allTitles.map((t) => t.slug));

  const seenMobiles = new Set<string>();
  const seenUsernames = new Set<string>();
  const rows: ExcelUserRow[] = [];

  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const mobileRaw = cellToText(row.getCell(colMap.get("mobile")!).value);
    const username = colMap.has("username") ? cellToText(row.getCell(colMap.get("username")!).value) : "";
    const firstName = colMap.has("first_name") ? cellToText(row.getCell(colMap.get("first_name")!).value) : "";
    const lastName = colMap.has("last_name") ? cellToText(row.getCell(colMap.get("last_name")!).value) : "";
    const contentSlug = colMap.has("content_slug") ? cellToText(row.getCell(colMap.get("content_slug")!).value) : "";

    if (!mobileRaw && !username && !firstName && !lastName && !contentSlug) {
      continue; // Skip completely blank rows
    }

    const errors: string[] = [];
    const mobileE164 = mobileRaw ? normalizeIranMobile(mobileRaw) : null;
    if (!mobileE164) {
      errors.push("Invalid or missing mobile number");
    } else if (seenMobiles.has(mobileE164)) {
      errors.push("Duplicate mobile number in spreadsheet");
    } else {
      seenMobiles.add(mobileE164);
    }

    if (username) {
      const lowerU = username.toLowerCase();
      if (seenUsernames.has(lowerU)) {
        errors.push("Duplicate username in spreadsheet");
      } else {
        seenUsernames.add(lowerU);
      }
      const ownerMobile = existingUsernames.get(lowerU);
      if (ownerMobile && ownerMobile !== mobileE164) {
        errors.push("Username already belongs to another user");
      }
    }

    if (contentSlug && !slugSet.has(contentSlug)) {
      errors.push(`Unknown content_slug: ${contentSlug}`);
    }

    rows.push({
      rowNumber: r,
      mobileRaw,
      mobileE164,
      username,
      firstName,
      lastName,
      contentSlug,
      status: errors.length === 0 ? "valid" : "error",
      errors,
    });
  }

  return {
    rows,
    validCount: rows.filter((r) => r.status === "valid").length,
    errorCount: rows.filter((r) => r.status === "error").length,
  };
}

export async function commitUsersExcel(validRows: ExcelUserRow[]): Promise<{ created: number; updated: number; granted: number }> {
  const db = getDb();
  let created = 0;
  let updated = 0;
  let granted = 0;

  const slugs = Array.from(new Set(validRows.map((r) => r.contentSlug).filter(Boolean)));
  const titleMap = new Map<string, string>();
  if (slugs.length > 0) {
    const foundTitles = await db.select().from(titles).where(inArray(titles.slug, slugs));
    for (const t of foundTitles) titleMap.set(t.slug, t.id);
  }

  await db.transaction(async (tx) => {
    for (const row of validRows) {
      if (row.status !== "valid" || !row.mobileE164) continue;

      const [existing] = await tx
        .select()
        .from(users)
        .where(eq(users.mobileE164, row.mobileE164))
        .limit(1);

      let userId: string;
      if (existing) {
        // Never escalate role or unsuspend
        await tx
          .update(users)
          .set({
            firstName: row.firstName || existing.firstName,
            lastName: row.lastName || existing.lastName,
            adminApproved: true,
            profileCompleted: Boolean(row.firstName || existing.firstName),
          })
          .where(eq(users.id, existing.id));
        userId = existing.id;
        updated++;
      } else {
        const uname = row.username || `user_${row.mobileE164.slice(-4)}_${Math.random().toString(36).slice(2, 6)}`;
        const [ins] = await tx
          .insert(users)
          .values({
            mobileE164: row.mobileE164,
            username: uname,
            firstName: row.firstName,
            lastName: row.lastName,
            role: "user",
            adminApproved: true,
            active: true,
            profileCompleted: Boolean(row.firstName && row.lastName),
          })
          .returning();
        userId = ins.id;
        created++;
      }

      if (row.contentSlug) {
        const titleId = titleMap.get(row.contentSlug);
        if (titleId) {
          await tx
            .insert(grants)
            .values({ userId, titleId })
            .onConflictDoNothing();
          granted++;
        }
      }
    }
  });

  return { created, updated, granted };
}
