import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import { setupTestEnv, resetTestDatabase } from "./helpers/test-env";
import { closeDb, getDb } from "@/db";
import { otpChallenges, users } from "@/db/schema";
import { normalizeIranMobile } from "@/modules/auth/mobile";
import { requestOtp, verifyOtp, OTP_MAX_ATTEMPTS } from "@/modules/auth/otp";
import { clearFakeSmsOutbox, getLastFakeSms, setFakeSmsFailure } from "@/modules/auth/sms";
import { sanitizeReturnTo } from "@/modules/auth/session";
import { canAccessTitle } from "@/modules/access/policy";

describe("Increment 1: Auth, OTP, and Access Matrix", () => {
  beforeEach(async () => {
    setupTestEnv();
    clearFakeSmsOutbox();
    setFakeSmsFailure(false);
    await resetTestDatabase();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("normalizes Iranian mobile numbers with Persian/Arabic digits", () => {
    expect(normalizeIranMobile("۰۹۱۲۳۴۵۶۷۸۹")).toBe("+989123456789");
    expect(normalizeIranMobile("٠٩١٢٣٤٥٦٧٨٩")).toBe("+989123456789");
    expect(normalizeIranMobile("+98 912-345-6789")).toBe("+989123456789");
    expect(normalizeIranMobile("00989123456789")).toBe("+989123456789");
    expect(normalizeIranMobile("9123456789")).toBe("+989123456789");
    expect(normalizeIranMobile("08123456789")).toBeNull();
  });

  it("handles OTP lifecycle: wrong, expired, replayed, concurrent submit, resend flood, and provider outage", async () => {
    const mobile = "+989121112233";

    // Provider outage
    setFakeSmsFailure(true);
    const failRes = await requestOtp(mobile, "1.2.3.4");
    expect(failRes.ok).toBe(false);
    expect(failRes.ok === false && failRes.reason).toBe("delivery_failed");
    setFakeSmsFailure(false);

    // Valid request
    const req1 = await requestOtp(mobile, "1.2.3.4");
    expect(req1.ok).toBe(true);
    const sms1 = getLastFakeSms(mobile);
    expect(sms1?.code).toMatch(/^\d{6}$/);

    // Resend flood within 60s
    const req2 = await requestOtp(mobile, "1.2.3.4");
    expect(req2.ok).toBe(false);
    expect(req2.ok === false && req2.reason).toBe("resend_wait");

    // Wrong code increments attempts up to max
    for (let i = 0; i < OTP_MAX_ATTEMPTS; i++) {
      const bad = await verifyOtp(mobile, "000000");
      expect(bad.ok).toBe(false);
    }
    const locked = await verifyOtp(mobile, sms1!.code);
    expect(locked.ok).toBe(false);
    expect(locked.ok === false && locked.reason).toBe("too_many_attempts");

    // Fresh challenge for concurrent submit & replay test
    const db = getDb();
    await db.update(otpChallenges).set({ consumedAt: new Date() }).where(eq(otpChallenges.mobileE164, mobile));
    const req3 = await requestOtp(mobile, "1.2.3.5");
    expect(req3.ok).toBe(true);
    const sms3 = getLastFakeSms(mobile)!;

    // Concurrent verify: at most one succeeds
    const [v1, v2] = await Promise.all([
      verifyOtp(mobile, sms3.code),
      verifyOtp(mobile, sms3.code),
    ]);
    const successes = [v1, v2].filter((r) => r.ok);
    expect(successes.length).toBe(1);

    // Replay after consumption fails
    const replay = await verifyOtp(mobile, sms3.code);
    expect(replay.ok).toBe(false);

    // Expired challenge fails
    await db
      .update(otpChallenges)
      .set({ consumedAt: null, expiresAt: new Date(Date.now() - 1000) })
      .where(eq(otpChallenges.mobileE164, mobile));
    const expired = await verifyOtp(mobile, sms3.code);
    expect(expired.ok).toBe(false);
  });

  it("enforces access matrix across ordinary, approved, selected, suspended, and admin accounts", () => {
    const publishedAll = { accessMode: "all" as const, publishedAt: new Date() };
    const publishedApproved = { accessMode: "admin_approved" as const, publishedAt: new Date() };
    const publishedSelected = { accessMode: "selected" as const, publishedAt: new Date() };
    const draftTitle = { accessMode: "all" as const, publishedAt: null };

    const ordinary = { role: "user" as const, active: true, adminApproved: false };
    const approved = { role: "user" as const, active: true, adminApproved: true };
    const suspended = { role: "user" as const, active: false, adminApproved: true };
    const admin = { role: "admin" as const, active: true, adminApproved: true };

    expect(canAccessTitle(null, publishedAll, false)).toBe(false);
    expect(canAccessTitle(suspended, publishedAll, true)).toBe(false);
    expect(canAccessTitle(ordinary, publishedAll, false)).toBe(true);
    expect(canAccessTitle(ordinary, publishedApproved, false)).toBe(false);
    expect(canAccessTitle(approved, publishedApproved, false)).toBe(true);
    expect(canAccessTitle(approved, publishedSelected, false)).toBe(false);
    expect(canAccessTitle(ordinary, publishedSelected, true)).toBe(true);
    expect(canAccessTitle(ordinary, draftTitle, true)).toBe(false);
    expect(canAccessTitle(admin, draftTitle, false)).toBe(true);
  });

  it("sanitizes returnTo to safe same-origin relative paths", () => {
    expect(sanitizeReturnTo("/course/sales?episode=123")).toBe("/course/sales?episode=123");
    expect(sanitizeReturnTo("//evil.com")).toBe("/");
    expect(sanitizeReturnTo("https://evil.com")).toBe("/");
    expect(sanitizeReturnTo("/\\evil.com")).toBe("/");
    expect(sanitizeReturnTo(undefined)).toBe("/");
  });
});
