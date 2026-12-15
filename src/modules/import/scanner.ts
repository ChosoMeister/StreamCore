import fs from "fs/promises";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { chapters, items, media, titles } from "@/db/schema";
import { getConfig } from "@/lib/config";
import { probeMp4File } from "./ffprobe";

/**
 * Parses numeric prefix like "01-مقدمات", "2-فصل", "10-فصل"
 * into { sort: 1 | 2 | 10, label: "مقدمات" }.
 */
export function parseNumericPrefix(rawName: string): { sort: number; label: string } {
  const withoutExt = rawName.replace(/\.mp4$/i, "");
  const match = withoutExt.match(/^(\d+)[\s._-]+(.+)$/);
  if (match) {
    return {
      sort: parseInt(match[1], 10),
      label: match[2].trim(),
    };
  }
  return {
    sort: 999999,
    label: withoutExt.trim(),
  };
}

function isHiddenOrTemp(name: string): boolean {
  return (
    name.startsWith(".") ||
    name.endsWith(".part") ||
    name.endsWith(".tmp") ||
    name.endsWith(".crdownload")
  );
}

async function isCanonicalInside(rootReal: string, targetPath: string): Promise<boolean> {
  try {
    const stat = await fs.lstat(targetPath);
    if (stat.isSymbolicLink()) return false;
    const real = await fs.realpath(targetPath);
    return real.startsWith(rootReal + path.sep);
  } catch {
    return false;
  }
}

export interface ScannedEntry {
  previewId: string;
  relativePath: string;
  chapterFolder?: string;
  chapterLabel?: string;
  chapterSort?: number;
  label: string;
  sort: number;
  size: number;
  mtime: number;
  durationMs: number;
  category: "new" | "unchanged" | "changed" | "missing" | "unsupported";
  reason?: string;
  mediaId?: string;
}

export interface ScanPreviewResult {
  mode: "course" | "singles";
  entries: ScannedEntry[];
}

export async function scanCourseFolder(titleId: string): Promise<ScanPreviewResult> {
  const db = getDb();
  const config = getConfig();
  const [title] = await db.select().from(titles).where(eq(titles.id, titleId)).limit(1);
  if (!title || title.kind !== "course") {
    throw new Error("Course title not found");
  }

  const rootReal = await fs.realpath(config.MEDIA_ROOT);
  const courseDir = path.join(rootReal, "courses", title.slug);

  const existingMedia = await db.select().from(media);
  const mediaByPath = new Map(existingMedia.map((m) => [m.relativePath, m]));

  const existingItems = await db
    .select({ item: items, media: media })
    .from(items)
    .innerJoin(media, eq(items.mediaId, media.id))
    .where(eq(items.titleId, titleId));

  const seenPaths = new Set<string>();
  const entries: ScannedEntry[] = [];

  if (await isCanonicalInside(rootReal, courseDir)) {
    const chapterDirents = await fs.readdir(courseDir, { withFileTypes: true });
    for (const chDir of chapterDirents) {
      if (!chDir.isDirectory() || isHiddenOrTemp(chDir.name)) continue;
      const chPath = path.join(courseDir, chDir.name);
      if (!(await isCanonicalInside(rootReal, chPath))) continue;

      const chParsed = parseNumericPrefix(chDir.name);
      const fileDirents = await fs.readdir(chPath, { withFileTypes: true });

      for (const f of fileDirents) {
        if (!f.isFile() || isHiddenOrTemp(f.name) || !f.name.toLowerCase().endsWith(".mp4")) {
          continue;
        }
        const filePath = path.join(chPath, f.name);
        if (!(await isCanonicalInside(rootReal, filePath))) continue;

        const stat1 = await fs.stat(filePath);
        if (stat1.size === 0) {
          entries.push({
            previewId: `courses/${title.slug}/${chDir.name}/${f.name}`,
            relativePath: `courses/${title.slug}/${chDir.name}/${f.name}`,
            chapterFolder: chDir.name,
            chapterLabel: chParsed.label,
            chapterSort: chParsed.sort,
            label: parseNumericPrefix(f.name).label,
            sort: parseNumericPrefix(f.name).sort,
            size: 0,
            mtime: Math.trunc(stat1.mtimeMs),
            durationMs: 0,
            category: "unsupported",
            reason: "Empty file (0 bytes)",
          });
          continue;
        }

        const relPath = `courses/${title.slug}/${chDir.name}/${f.name}`;
        seenPaths.add(relPath);
        const itemParsed = parseNumericPrefix(f.name);
        const mtimeMs = Math.trunc(stat1.mtimeMs);
        const existing = mediaByPath.get(relPath);

        if (existing && existing.size === stat1.size && existing.mtime === mtimeMs && existing.status === "available") {
          entries.push({
            previewId: relPath,
            relativePath: relPath,
            chapterFolder: chDir.name,
            chapterLabel: chParsed.label,
            chapterSort: chParsed.sort,
            label: itemParsed.label,
            sort: itemParsed.sort,
            size: stat1.size,
            mtime: mtimeMs,
            durationMs: existing.durationMs,
            category: "unchanged",
            mediaId: existing.id,
          });
          continue;
        }

        const probe = await probeMp4File(filePath);
        if (!probe.supported) {
          entries.push({
            previewId: relPath,
            relativePath: relPath,
            chapterFolder: chDir.name,
            chapterLabel: chParsed.label,
            chapterSort: chParsed.sort,
            label: itemParsed.label,
            sort: itemParsed.sort,
            size: stat1.size,
            mtime: mtimeMs,
            durationMs: probe.durationMs,
            category: "unsupported",
            reason: probe.reason,
            mediaId: existing?.id,
          });
          continue;
        }

        entries.push({
          previewId: relPath,
          relativePath: relPath,
          chapterFolder: chDir.name,
          chapterLabel: chParsed.label,
          chapterSort: chParsed.sort,
          label: itemParsed.label,
          sort: itemParsed.sort,
          size: stat1.size,
          mtime: mtimeMs,
          durationMs: probe.durationMs,
          category: existing ? "changed" : "new",
          mediaId: existing?.id,
        });
      }
    }
  }

  // Detect missing files from existing items
  for (const row of existingItems) {
    if (!seenPaths.has(row.media.relativePath) && row.media.status !== "unavailable") {
      entries.push({
        previewId: row.media.relativePath,
        relativePath: row.media.relativePath,
        label: row.item.label,
        sort: row.item.sort,
        size: row.media.size,
        mtime: row.media.mtime,
        durationMs: row.media.durationMs,
        category: "missing",
        mediaId: row.media.id,
      });
    }
  }

  entries.sort((a, b) => (a.chapterSort ?? 0) - (b.chapterSort ?? 0) || a.sort - b.sort);
  return { mode: "course", entries };
}

export async function scanSinglesFolder(): Promise<ScanPreviewResult> {
  const db = getDb();
  const config = getConfig();
  const rootReal = await fs.realpath(config.MEDIA_ROOT);
  const singlesDir = path.join(rootReal, "singles");

  const existingMedia = await db.select().from(media);
  const mediaByPath = new Map(existingMedia.map((m) => [m.relativePath, m]));

  const entries: ScannedEntry[] = [];
  if (await isCanonicalInside(rootReal, singlesDir)) {
    const fileDirents = await fs.readdir(singlesDir, { withFileTypes: true });
    for (const f of fileDirents) {
      if (!f.isFile() || isHiddenOrTemp(f.name) || !f.name.toLowerCase().endsWith(".mp4")) {
        continue;
      }
      const filePath = path.join(singlesDir, f.name);
      if (!(await isCanonicalInside(rootReal, filePath))) continue;

      const stat1 = await fs.stat(filePath);
      const relPath = `singles/${f.name}`;
      const parsed = parseNumericPrefix(f.name);
      if (stat1.size === 0) {
        entries.push({
          previewId: relPath,
          relativePath: relPath,
          label: parsed.label,
          sort: parsed.sort,
          size: 0,
          mtime: Math.trunc(stat1.mtimeMs),
          durationMs: 0,
          category: "unsupported",
          reason: "Empty file (0 bytes)",
        });
        continue;
      }

      const mtimeMs = Math.trunc(stat1.mtimeMs);
      const existing = mediaByPath.get(relPath);
      if (existing && existing.size === stat1.size && existing.mtime === mtimeMs && existing.status === "available") {
        entries.push({
          previewId: relPath,
          relativePath: relPath,
          label: parsed.label,
          sort: parsed.sort,
          size: stat1.size,
          mtime: mtimeMs,
          durationMs: existing.durationMs,
          category: "unchanged",
          mediaId: existing.id,
        });
        continue;
      }

      const probe = await probeMp4File(filePath);
      if (!probe.supported) {
        entries.push({
          previewId: relPath,
          relativePath: relPath,
          label: parsed.label,
          sort: parsed.sort,
          size: stat1.size,
          mtime: mtimeMs,
          durationMs: probe.durationMs,
          category: "unsupported",
          reason: probe.reason,
          mediaId: existing?.id,
        });
        continue;
      }

      entries.push({
        previewId: relPath,
        relativePath: relPath,
        label: parsed.label,
        sort: parsed.sort,
        size: stat1.size,
        mtime: mtimeMs,
        durationMs: probe.durationMs,
        category: existing ? "changed" : "new",
        mediaId: existing?.id,
      });
    }
  }

  return { mode: "singles", entries };
}

export async function commitImport(
  mode: "course" | "singles",
  titleId: string | undefined,
  selectedPreviewIds: string[]
): Promise<{ imported: number; updated: number; markedMissing: number }> {
  const preview =
    mode === "course"
      ? await scanCourseFolder(titleId!)
      : await scanSinglesFolder();

  const selectedSet = new Set(selectedPreviewIds);
  const toProcess = preview.entries.filter((e) => selectedSet.has(e.previewId));

  const db = getDb();
  let imported = 0;
  let updated = 0;
  let markedMissing = 0;

  await db.transaction(async (tx) => {
    for (const entry of toProcess) {
      if (entry.category === "missing" && entry.mediaId) {
        await tx
          .update(media)
          .set({ status: "unavailable", lastChecked: new Date() })
          .where(eq(media.id, entry.mediaId));
        markedMissing++;
        continue;
      }

      if (entry.category === "changed" && entry.mediaId) {
        await tx
          .update(media)
          .set({
            size: entry.size,
            mtime: entry.mtime,
            durationMs: entry.durationMs,
            status: "available",
            lastChecked: new Date(),
          })
          .where(eq(media.id, entry.mediaId));
        updated++;
        continue;
      }

      if (entry.category === "new") {
        const [newMedia] = await tx
          .insert(media)
          .values({
            relativePath: entry.relativePath,
            size: entry.size,
            mtime: entry.mtime,
            durationMs: entry.durationMs,
            status: "available",
          })
          .returning();

        if (mode === "course" && titleId && entry.chapterFolder) {
          const [existingChapter] = await tx
            .select()
            .from(chapters)
            .where(eq(chapters.titleId, titleId))
            .then((rows) => rows.filter((r) => r.sourceFolder === entry.chapterFolder));

          let chapterId = existingChapter?.id;
          if (!chapterId) {
            const [createdChapter] = await tx
              .insert(chapters)
              .values({
                titleId,
                sourceFolder: entry.chapterFolder,
                title: entry.chapterLabel || entry.chapterFolder,
                sort: entry.chapterSort ?? 0,
              })
              .returning();
            chapterId = createdChapter.id;
          }

          await tx.insert(items).values({
            titleId,
            chapterId,
            mediaId: newMedia.id,
            label: entry.label,
            sort: entry.sort,
            publishedAt: null, // New episodes stay draft until explicitly published
          });
          imported++;
        } else if (mode === "singles") {
          const slugBase = entry.label
            .toLowerCase()
            .replace(/[^a-z0-9\u0600-\u06ff]+/g, "-")
            .replace(/^-|-$/g, "") || "single";
          const slug = `${slugBase}-${Date.now().toString(36)}`;
          const [newTitle] = await tx
            .insert(titles)
            .values({
              slug,
              kind: "single",
              title: entry.label,
              accessMode: "selected",
              publishedAt: null,
            })
            .returning();

          await tx.insert(items).values({
            titleId: newTitle.id,
            chapterId: null,
            mediaId: newMedia.id,
            label: entry.label,
            sort: 1,
            publishedAt: null,
          });
          imported++;
        }
      }
    }
  });

  return { imported, updated, markedMissing };
}
