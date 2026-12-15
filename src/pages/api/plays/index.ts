import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { getDb } from "@/db";
import { plays } from "@/db/schema";
import { verifyCsrfOrigin } from "@/modules/auth/csrf";
import { SESSION_COOKIE_NAME } from "@/modules/auth/session-token";
import { loadPlaybackItem } from "@/modules/playback/access";

const startPlaySchema = z.object({ itemId: z.string().uuid() });

export const config = { api: { bodyParser: { sizeLimit: "2kb" } } };

export default async function startPlay(request: NextApiRequest, response: NextApiResponse) {
  response.setHeader("Cache-Control", "private, no-store");
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).end();
  }

  const headers = new Headers();
  for (const key of ["origin", "referer"]) {
    const value = request.headers[key];
    if (typeof value === "string") headers.set(key, value);
  }
  if (!verifyCsrfOrigin({ headers })) return response.status(403).json({ error: "Invalid origin" });

  const parsed = startPlaySchema.safeParse(request.body);
  const lookup = await loadPlaybackItem(
    request.cookies[SESSION_COOKIE_NAME],
    parsed.success ? parsed.data.itemId : null,
  );
  if (!lookup) return response.status(401).json({ error: "Unauthorized" });
  if (!parsed.success) return response.status(400).json({ error: "Invalid itemId" });
  if (lookup.status === 404) return response.status(404).json({ error: "Not found" });

  const [play] = await getDb().insert(plays)
    .values({ userId: lookup.userId, itemId: lookup.itemId })
    .returning({ id: plays.id });

  return response.status(201).json({ playId: play.id });
}
