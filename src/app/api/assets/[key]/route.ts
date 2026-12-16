import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { grants, settings, titles } from "@/db/schema";
import { getConfig } from "@/lib/config";
import { canAccessTitle } from "@/modules/access/policy";
import { getCurrentUser } from "@/modules/auth/session";
import { privateJson } from "@/lib/http";

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string }> }
) {
  const { key } = await context.params;
  if (!/^[a-f0-9-]+\.(png|jpg|jpeg|webp)$/i.test(key)) {
    return privateJson({ error: "Not found" }, 404);
  }

  const db = getDb();
  const [siteSettings] = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
  const isSiteLogo = siteSettings?.logoKey === key;

  if (!isSiteLogo) {
    const user = await getCurrentUser();
    if (!user) return privateJson({ error: "Unauthorized" }, 401);

    const [title] = await db.select().from(titles).where(eq(titles.coverKey, key)).limit(1);
    if (!title) return privateJson({ error: "Not found" }, 404);

    let hasGrant = false;
    if (title.accessMode === "selected" && user.role !== "admin") {
      const userGrants = await db.select().from(grants).where(eq(grants.userId, user.id));
      hasGrant = userGrants.some((g) => g.titleId === title.id);
    }
    if (!canAccessTitle(user, title, hasGrant)) {
      return privateJson({ error: "Not found" }, 404);
    }
  }

  const config = getConfig();
  const etag = `"${key}"`;
  if (_request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "private, max-age=86400, immutable",
      },
    });
  }

  const filePath = path.join(config.BRAND_ASSETS_ROOT, key);
  try {
    const buf = await fs.readFile(filePath);
    const ext = path.extname(key).toLowerCase();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": MIME_BY_EXT[ext] ?? "application/octet-stream",
        "Cache-Control": "private, max-age=86400, immutable",
        ETag: etag,
      },
    });
  } catch {
    return privateJson({ error: "Not found" }, 404);
  }
}
