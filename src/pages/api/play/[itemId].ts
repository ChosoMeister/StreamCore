import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import type { NextApiRequest, NextApiResponse } from "next";
import { getConfig } from "@/lib/config";
import { SESSION_COOKIE_NAME } from "@/modules/auth/session-token";
import { loadPlaybackItem } from "@/modules/playback/access";
import { buildXAccelRedirectPath } from "@/modules/playback/xaccel";

export const config = { api: { bodyParser: false, responseLimit: false } };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function handlePlay(request: NextApiRequest, response: NextApiResponse) {
  response.setHeader("Cache-Control", "private, no-store");
  response.setHeader("Content-Disposition", "inline");
  if (request.headers["sec-fetch-dest"] === "document") {
    return void response.status(403).json({ error: "Direct download is not allowed" });
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.setHeader("Allow", "GET, HEAD");
    return void response.status(405).end();
  }

  const { itemId } = request.query;
  const lookup = await loadPlaybackItem(
    request.cookies[SESSION_COOKIE_NAME],
    typeof itemId === "string" && uuid.test(itemId) ? itemId : null,
  );
  if (!lookup) return response.status(401).json({ error: "Unauthorized" });
  if (lookup.status === 404) return response.status(404).json({ error: "Not found" });

  const redirect = buildXAccelRedirectPath(lookup.relativePath);
  if (!redirect) return response.status(404).json({ error: "Not found" });

  const { NODE_ENV, MEDIA_ROOT } = getConfig();
  if (NODE_ENV !== "development" || request.headers["x-streamcore-proxy"] === "nginx") {
    response.setHeader("Content-Type", "video/mp4");
    response.setHeader("X-Accel-Redirect", redirect);
    return void response.status(200).end();
  }

  const filePath = path.join(MEDIA_ROOT, lookup.relativePath);
  const stat = await fs.promises.stat(filePath).catch(() => null);
  if (!stat?.isFile()) return response.status(404).json({ error: "Not found" });

  response.setHeader("Content-Type", "video/mp4");
  response.setHeader("Accept-Ranges", "bytes");
  const { size } = stat;
  let start = 0;
  let end = size - 1;
  const range = request.headers.range;
  if (range?.startsWith("bytes=")) {
    const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (parts?.[1]) {
      start = Number(parts[1]);
      if (parts[2]) end = Math.min(end, Number(parts[2]));
    } else if (parts?.[2]) {
      start = Math.max(0, size - Number(parts[2]));
    }
    if (!parts || (!parts[1] && !parts[2]) || start > end || start >= size) {
      response.setHeader("Content-Range", `bytes */${size}`);
      return void response.status(416).end();
    }
    response.status(206);
    response.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
  }

  response.setHeader("Content-Length", String(end - start + 1));
  if (request.method === "HEAD" || size === 0) return void response.end();

  await pipeline(fs.createReadStream(filePath, { start, end }), response).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ERR_STREAM_PREMATURE_CLOSE") throw error;
  });
}
