import crypto from "crypto";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { otpChallenges, users } from "@/db/schema";
import { getConfig } from "@/lib/config";
import { sendOtpSms } from "./sms";

export const OTP_TTL_SECONDS = 120;
export const OTP_RESEND_DELAY_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;
export const MOBILE_HOURLY_LIMIT = 5;
export const IP_HOURLY_LIMIT = 20;

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtpCode(mobileE164: string, code: string, secret?: string): string {
  const { OTP_HMAC_SECRET } = getConfig();
  return crypto
    .createHmac("sha256", secret ?? OTP_HMAC_SECRET)
    .update(`${mobileE164}:${code}`)
    .digest("hex");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function checkAndIncrementRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  const db = getDb();
  const now = new Date();
  const windowCutoff = new Date(now.getTime() - windowSeconds * 1000);

  const result = await db.execute<{ allowed: boolean }>(sql`
    INSERT INTO rate_limits (key, count, window_start)
    VALUES (${key}, 1, ${now})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE
        WHEN rate_limits.window_start < ${windowCutoff} THEN 1
        ELSE rate_limits.count + 1
      END,
      window_start = CASE
        WHEN rate_limits.window_start < ${windowCutoff} THEN ${now}
        ELSE rate_limits.window_start
      END
    RETURNING (count <= ${limit}) AS allowed
  `);

  return Boolean(result.rows[0]?.allowed);
}

export type RequestOtpResult =
  | { ok: true }
  | { ok: false; reason: "rate_limited" | "resend_wait" | "budget_exceeded" | "delivery_failed"; retryAfterSec?: number };

export async function requestOtp(mobileE164: string, clientIp: string): Promise<RequestOtpResult> {
  const db = getDb();
  const config = getConfig();
  const now = new Date();

  // Check resend delay on latest unconsumed challenge
  const [latest] = await db
    .select()
    .from(otpChallenges)
    .where(and(eq(otpChallenges.mobileE164, mobileE164), isNull(otpChallenges.consumedAt)))
    .orderBy(desc(otpChallenges.createdAt))
    .limit(1);

  if (latest) {
    const elapsedSec = (now.getTime() - latest.createdAt.getTime()) / 1000;
    if (elapsedSec < OTP_RESEND_DELAY_SECONDS) {
      return {
        ok: false,
        reason: "resend_wait",
        retryAfterSec: Math.ceil(OTP_RESEND_DELAY_SECONDS - elapsedSec),
      };
    }
  }

  // Rate limits in PostgreSQL
  const mobileAllowed = await checkAndIncrementRateLimit(`otp:mobile:${mobileE164}`, MOBILE_HOURLY_LIMIT, 3600);
  if (!mobileAllowed) {
    return { ok: false, reason: "rate_limited" };
  }

  const ipAllowed = await checkAndIncrementRateLimit(`otp:ip:${clientIp}`, IP_HOURLY_LIMIT, 3600);
  if (!ipAllowed) {
    return { ok: false, reason: "rate_limited" };
  }

  const dayKey = now.toISOString().slice(0, 10);
  const budgetAllowed = await checkAndIncrementRateLimit(`otp:budget:${dayKey}`, config.SMS_DAILY_BUDGET, 86400);
  if (!budgetAllowed) {
    return { ok: false, reason: "budget_exceeded" };
  }

  // Invalidate older unconsumed challenges for this mobile
  await db
    .update(otpChallenges)
    .set({ consumedAt: now })
    .where(and(eq(otpChallenges.mobileE164, mobileE164), isNull(otpChallenges.consumedAt)));

  const code = generateOtpCode();
  const codeHmac = hashOtpCode(mobileE164, code);
  const expiresAt = new Date(now.getTime() + OTP_TTL_SECONDS * 1000);

  const [challenge] = await db
    .insert(otpChallenges)
    .values({
      mobileE164,
      codeHmac,
      expiresAt,
      deliveryState: "pending",
    })
    .returning({ id: otpChallenges.id });

  const smsRes = await sendOtpSms(mobileE164, code);
  if (!smsRes.ok) {
    await db
      .update(otpChallenges)
      .set({ deliveryState: "failed", consumedAt: new Date() })
      .where(eq(otpChallenges.id, challenge.id));
    return { ok: false, reason: "delivery_failed" };
  }

  await db
    .update(otpChallenges)
    .set({ deliveryState: "sent" })
    .where(eq(otpChallenges.id, challenge.id));

  return { ok: true };
}

export type VerifyOtpResult =
  | { ok: true; user: typeof users.$inferSelect; isNewUser: boolean }
  | { ok: false; reason: "invalid_or_expired" | "too_many_attempts" | "suspended" };

export async function verifyOtp(mobileE164: string, rawCode: string): Promise<VerifyOtpResult> {
  const db = getDb();
  const now = new Date();
  const code = rawCode.trim();
  const candidateHmac = hashOtpCode(mobileE164, code);

  // Find latest active challenge
  const [challenge] = await db
    .select()
    .from(otpChallenges)
    .where(
      and(
        eq(otpChallenges.mobileE164, mobileE164),
        isNull(otpChallenges.consumedAt),
        gt(otpChallenges.expiresAt, now)
      )
    )
    .orderBy(desc(otpChallenges.createdAt))
    .limit(1);

  if (!challenge) {
    return { ok: false, reason: "invalid_or_expired" };
  }

  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    return { ok: false, reason: "too_many_attempts" };
  }

  const { OTP_HMAC_SECRET_PREV } = getConfig();
  const prevHmac = OTP_HMAC_SECRET_PREV ? hashOtpCode(mobileE164, code, OTP_HMAC_SECRET_PREV) : null;
  const matchesCurrent = timingSafeEqualHex(challenge.codeHmac, candidateHmac);
  const matchesPrev = prevHmac ? timingSafeEqualHex(challenge.codeHmac, prevHmac) : false;
  if (!matchesCurrent && !matchesPrev) {
    await db
      .update(otpChallenges)
      .set({ attempts: sql`${otpChallenges.attempts} + 1` })
      .where(eq(otpChallenges.id, challenge.id));
    return { ok: false, reason: "invalid_or_expired" };
  }

  // Atomic consumption: only one concurrent request can succeed
  const [consumed] = await db
    .update(otpChallenges)
    .set({ consumedAt: now })
    .where(
      and(
        eq(otpChallenges.id, challenge.id),
        isNull(otpChallenges.consumedAt),
        gt(otpChallenges.expiresAt, now)
      )
    )
    .returning();

  if (!consumed) {
    return { ok: false, reason: "invalid_or_expired" };
  }

  // Find or create user
  const [existingUser] = await db
    .select()
    .from(users)
    .where(eq(users.mobileE164, mobileE164))
    .limit(1);

  if (existingUser) {
    if (!existingUser.active) {
      return { ok: false, reason: "suspended" };
    }
    const [updated] = await db
      .update(users)
      .set({ verifiedAt: existingUser.verifiedAt ?? now })
      .where(eq(users.id, existingUser.id))
      .returning();
    return { ok: true, user: updated, isNewUser: !updated.profileCompleted };
  }

  // Self-registered new user: generate non-phone username
  const randomSuffix = crypto.randomBytes(4).toString("hex");
  const username = `user_${randomSuffix}`;
  const [created] = await db
    .insert(users)
    .values({
      mobileE164,
      username,
      role: "user",
      adminApproved: false,
      active: true,
      profileCompleted: false,
      verifiedAt: now,
    })
    .returning();

  return { ok: true, user: created, isNewUser: true };
}
