import crypto from "crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb } from "@/db";
import { sessions, users } from "@/db/schema";
import { getConfig } from "@/lib/config";

export const SESSION_COOKIE_NAME = "sc_session";
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const db = getDb();
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    tokenHash,
    userId,
    expiresAt,
  });

  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  const config = getConfig();
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function revokeSessionByToken(token: string): Promise<void> {
  const db = getDb();
  const tokenHash = hashSessionToken(token);
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)));
}

export type AuthUser = typeof users.$inferSelect;

export async function getSessionUserFromToken(token: string | undefined): Promise<AuthUser | null> {
  if (!token) return null;
  const db = getDb();
  const tokenHash = hashSessionToken(token);
  const now = new Date();

  const rows = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
        eq(users.active, true)
      )
    )
    .limit(1);

  return rows[0]?.user ?? null;
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getSessionUserFromToken(token);
}

/**
 * Validates that a returnTo path is a safe same-origin relative path.
 * Rejects protocol-relative URLs (//evil.com), backslashes, or non-slash prefixes.
 */
export function sanitizeReturnTo(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return "/";
  }
  return trimmed;
}

/**
 * CSRF check for state-changing requests: verifies Origin or Referer matches APP_ORIGIN.
 */
export function verifyCsrfOrigin(request: Request): boolean {
  const config = getConfig();
  const expectedOrigin = new URL(config.APP_ORIGIN).origin;
  const allowedOrigins = new Set([expectedOrigin]);
  if (config.NODE_ENV === "development") {
    allowedOrigins.add("http://localhost:3000");
    allowedOrigins.add("http://localhost:8080");
    allowedOrigins.add("http://127.0.0.1:3000");
    allowedOrigins.add("http://127.0.0.1:8080");
  }

  const origin = request.headers.get("origin");
  if (origin) {
    return allowedOrigins.has(origin);
  }
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return allowedOrigins.has(new URL(referer).origin);
    } catch {
      return false;
    }
  }
  return false;
}
