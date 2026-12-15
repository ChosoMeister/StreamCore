import crypto from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  consumeVerificationToken,
  generatePowChallenge,
  verifyPowChallenge,
} from "@/modules/auth/human-verify";

const usedKeys = new Set<string>();

vi.mock("@/db", () => ({
  getDb: () => ({
    execute: async (query: { queryChunks?: unknown[] }) => {
      const raw = JSON.stringify(query);
      const match = /(challenge|vtoken):used:[a-f0-9]+/.exec(raw);
      const key = match?.[0] ?? "";
      if (!key || usedKeys.has(key)) {
        return { rows: [] };
      }
      usedKeys.add(key);
      return { rows: [{ key }] };
    },
  }),
}));

beforeAll(() => {
  process.env.DATABASE_URL = "postgres://postgres:postgres@localhost:5432/postgres";
  process.env.APP_ORIGIN = "http://localhost:3000";
  process.env.MEDIA_ROOT = "/tmp/media";
  process.env.BRAND_ASSETS_ROOT = "/tmp/assets";
  process.env.SMS_PROVIDER = "fake";
  process.env.OTP_HMAC_SECRET = "test-otp-hmac-secret-123456";
  process.env.SESSION_SECRET = "test-session-secret-123456";
});

function solveNonce(salt: string, difficulty: number): number {
  let nonce = 0;
  while (true) {
    const digest = crypto.createHash("sha256").update(`${salt}:${nonce}`).digest();
    if (digest.readUInt32BE(0) >>> (32 - difficulty) === 0) return nonce;
    nonce++;
  }
}

describe("Offline PoW HumanVerifyWidget", () => {
  it("verifies a valid PoW challenge and enforces single-use on both challenge and token", async () => {
    const challenge = generatePowChallenge();
    const nonce = solveNonce(challenge.salt, challenge.difficulty);

    const res = await verifyPowChallenge({
      challengeId: challenge.challenge_id,
      nonce,
      elapsedMs: 200,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    // Challenge replay must fail
    const replay = await verifyPowChallenge({
      challengeId: challenge.challenge_id,
      nonce,
      elapsedMs: 200,
    });
    expect(replay.ok).toBe(false);

    // Verification token works once and cannot be replayed
    expect(await consumeVerificationToken(res.verificationToken)).toBe(true);
    expect(await consumeVerificationToken(res.verificationToken)).toBe(false);
  });

  it("rejects honeypot and too-fast submissions", async () => {
    const challenge = generatePowChallenge();
    const nonce = solveNonce(challenge.salt, challenge.difficulty);

    const bot = await verifyPowChallenge({
      challengeId: challenge.challenge_id,
      nonce,
      elapsedMs: 200,
      honeypot: "http://spam.example",
    });
    expect(bot.ok).toBe(false);

    const fast = await verifyPowChallenge({
      challengeId: challenge.challenge_id,
      nonce,
      elapsedMs: 10,
    });
    expect(fast.ok).toBe(false);
  });
});
