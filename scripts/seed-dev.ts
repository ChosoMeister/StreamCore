import { execFileSync } from "child_process";
import fs from "fs/promises";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb, closeDb } from "../src/db";
import { titles } from "../src/db/schema";
import { getConfig } from "../src/lib/config";
import { scanCourseFolder, scanSinglesFolder, commitImport } from "../src/modules/import/scanner";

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
      "-movflags",
      "+faststart",
      dest,
    ],
    { stdio: "pipe" }
  );
}

async function main() {
  const config = getConfig();
  if (config.NODE_ENV === "production") {
    throw new Error("seed-dev.ts must not run in production");
  }

  const courseDir = path.join(config.MEDIA_ROOT, "courses", "sales");
  const ch1 = path.join(courseDir, "01-مقدمات");
  const ch2 = path.join(courseDir, "02-مذاکره");
  const singlesDir = path.join(config.MEDIA_ROOT, "singles");

  await fs.mkdir(ch1, { recursive: true });
  await fs.mkdir(ch2, { recursive: true });
  await fs.mkdir(singlesDir, { recursive: true });

  for (let i = 1; i <= 10; i++) {
    makeTinyMp4(path.join(ch1, `${i}-قسمت-${i}.mp4`));
  }
  for (let i = 1; i <= 5; i++) {
    makeTinyMp4(path.join(ch2, `${i}-جلسه-${i}.mp4`));
  }
  makeTinyMp4(path.join(singlesDir, "intro.mp4"));

  const db = getDb();
  try {
    let [course] = await db.select().from(titles).where(eq(titles.slug, "sales")).limit(1);
    if (!course) {
      [course] = await db
        .insert(titles)
        .values({
          slug: "sales",
          kind: "course",
          title: "اصول فروش",
          accessMode: "selected",
        })
        .returning();
    }

    const courseScan = await scanCourseFolder(course.id);
    const courseIds = courseScan.entries.filter((e) => e.category === "new").map((e) => e.previewId);
    if (courseIds.length > 0) {
      await commitImport("course", course.id, courseIds);
    }

    const singlesScan = await scanSinglesFolder();
    const singleIds = singlesScan.entries.filter((e) => e.category === "new").map((e) => e.previewId);
    if (singleIds.length > 0) {
      await commitImport("singles", undefined, singleIds);
    }

    console.log(`Seeded course (${courseIds.length} items) and singles (${singleIds.length} items).`);
  } finally {
    await closeDb();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
