import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { grants, items, media, titles } from "@/db/schema";
import { getConfig } from "@/lib/config";
import { canAccessTitle } from "@/modules/access/policy";
import { buildXAccelRedirectPath } from "@/modules/playback/xaccel";
import { privateJson, requireAuth } from "@/lib/http";

async function handlePlay(request: Request, itemId: string): Promise<NextResponse> {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(itemId)) {
    return privateJson({ error: "Not found" }, 404);
  }

  const db = getDb();
  const rows = await db
    .select({
      item: items,
      title: titles,
      media: media,
    })
    .from(items)
    .innerJoin(titles, eq(items.titleId, titles.id))
    .innerJoin(media, eq(items.mediaId, media.id))
    .where(eq(items.id, itemId))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return privateJson({ error: "Not found" }, 404);
  }

  if (row.media.status !== "available") {
    return privateJson({ error: "Not found" }, 404);
  }

  // Regular users require both title and item to be published
  if (auth.user.role !== "admin" && !row.item.publishedAt) {
    return privateJson({ error: "Not found" }, 404);
  }

  let hasGrant = false;
  if (row.title.accessMode === "selected" && auth.user.role !== "admin") {
    const [grant] = await db
      .select({ id: grants.id })
      .from(grants)
      .where(and(eq(grants.userId, auth.user.id), eq(grants.titleId, row.title.id)))
      .limit(1);
    hasGrant = Boolean(grant);
  }

  if (!canAccessTitle(auth.user, row.title, hasGrant)) {
    return privateJson({ error: "Not found" }, 404);
  }

  const xAccelPath = buildXAccelRedirectPath(row.media.relativePath);
  if (!xAccelPath) {
    return privateJson({ error: "Not found" }, 404);
  }

  const config = getConfig();
  if (config.NODE_ENV === "development" && request.headers.get("x-streamcore-proxy") !== "nginx") {
    const filePath = path.join(config.MEDIA_ROOT, row.media.relativePath);
    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(filePath);
    } catch {
      return privateJson({ error: "Not found" }, 404);
    }

    const total = stat.size;
    const rangeHeader = request.headers.get("range");
    const baseHeaders: Record<string, string> = {
      "Content-Type": "video/mp4",
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store",
    };

    if (rangeHeader && rangeHeader.startsWith("bytes=")) {
      const [startStr, endStr] = rangeHeader.slice(6).split("-");
      const start = startStr ? parseInt(startStr, 10) : 0;
      const end = endStr ? Math.min(parseInt(endStr, 10), total - 1) : total - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
        return new NextResponse(null, {
          status: 416,
          headers: { ...baseHeaders, "Content-Range": `bytes */${total}` },
        });
      }
      const chunkSize = end - start + 1;
      const headers = {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${total}`,
        "Content-Length": String(chunkSize),
      };
      if (request.method === "HEAD") {
        return new NextResponse(null, { status: 206, headers });
      }
      const stream = Readable.toWeb(fs.createReadStream(filePath, { start, end })) as ReadableStream;
      return new NextResponse(stream, { status: 206, headers });
    }

    const headers = { ...baseHeaders, "Content-Length": String(total) };
    if (request.method === "HEAD") {
      return new NextResponse(null, { status: 200, headers });
    }
    const stream = Readable.toWeb(fs.createReadStream(filePath)) as ReadableStream;
    return new NextResponse(stream, { status: 200, headers });
  }

  return new NextResponse(null, {
    status: 200,
    headers: {
      "X-Accel-Redirect": xAccelPath,
      "Content-Type": "video/mp4",
      "Cache-Control": "private, no-store",
    },
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ itemId: string }> }
) {
  const { itemId } = await context.params;
  return handlePlay(request, itemId);
}

export async function HEAD(
  request: Request,
  context: { params: Promise<{ itemId: string }> }
) {
  const { itemId } = await context.params;
  return handlePlay(request, itemId);
}
