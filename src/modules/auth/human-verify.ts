import crypto from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { getConfig } from "@/lib/config";

export const POW_DIFFICULTY = 16;
export const CHALLENGE_TTL_MS = 180_000;
export const TOKEN_TTL_MS = 180_000;
export const MIN_ELAPSED_MS = 150;

export interface PowChallenge {
  challenge_id: string;
  salt: string;
  difficulty: number;
}

interface ChallengePayload {
  salt: string;
  nonceId: string;
  difficulty: number;
  iat: number;
  exp: number;
}

interface VerificationPayload {
  vId: string;
  exp: number;
}

function sign(encoded: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
}

function verifySignature(token: string, secret: string): string | null {
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expected = sign(encoded, secret);
  const bufA = Buffer.from(sig, "utf8");
  const bufB = Buffer.from(expected, "utf8");
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }
  return encoded;
}

function hasLeadingZeroBits(digest: Buffer, bits: number): boolean {
  if (bits <= 0) return true;
  const prefix = digest.readUInt32BE(0);
  return prefix >>> (32 - bits) === 0;
}

async function consumeOnce(key: string): Promise<boolean> {
  const db = getDb();
  const res = await db.execute<{ key: string }>(sql`
    INSERT INTO rate_limits (key, count, window_start)
    VALUES (${key}, 1, NOW())
    ON CONFLICT (key) DO NOTHING
    RETURNING key
  `);
  return Boolean(res.rows[0]?.key);
}

export function generatePowChallenge(): PowChallenge {
  const { OTP_HMAC_SECRET } = getConfig();
  const salt = crypto.randomBytes(16).toString("hex");
  const nonceId = crypto.randomBytes(12).toString("hex");
  const iat = Date.now();
  const payload: ChallengePayload = {
    salt,
    nonceId,
    difficulty: POW_DIFFICULTY,
    iat,
    exp: iat + CHALLENGE_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return {
    challenge_id: `${encoded}.${sign(encoded, OTP_HMAC_SECRET)}`,
    salt,
    difficulty: POW_DIFFICULTY,
  };
}

export async function verifyPowChallenge(input: {
  challengeId: string;
  nonce: number;
  elapsedMs: number;
  honeypot?: string;
}): Promise<{ ok: true; verificationToken: string } | { ok: false; reason: string }> {
  if (input.honeypot && input.honeypot.trim().length > 0) {
    return { ok: false, reason: "honeypot" };
  }
  if (!Number.isInteger(input.nonce) || input.nonce < 0) {
    return { ok: false, reason: "invalid_nonce" };
  }
  if (!Number.isFinite(input.elapsedMs) || input.elapsedMs < MIN_ELAPSED_MS) {
    return { ok: false, reason: "too_fast" };
  }

  const { OTP_HMAC_SECRET } = getConfig();
  const encoded = verifySignature(input.challengeId, OTP_HMAC_SECRET);
  if (!encoded) {
    return { ok: false, reason: "invalid_signature" };
  }

  let payload: ChallengePayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as ChallengePayload;
  } catch {
    return { ok: false, reason: "invalid_payload" };
  }

  if (payload.exp <= Date.now()) {
    return { ok: false, reason: "expired" };
  }

  const digest = crypto.createHash("sha256").update(`${payload.salt}:${input.nonce}`).digest();
  if (!hasLeadingZeroBits(digest, payload.difficulty)) {
    return { ok: false, reason: "invalid_pow" };
  }

  const fresh = await consumeOnce(`challenge:used:${payload.nonceId}`);
  if (!fresh) {
    return { ok: false, reason: "replayed" };
  }

  const vPayload: VerificationPayload = {
    vId: crypto.randomBytes(12).toString("hex"),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const vEncoded = Buffer.from(JSON.stringify(vPayload), "utf8").toString("base64url");
  return {
    ok: true,
    verificationToken: `${vEncoded}.${sign(vEncoded, OTP_HMAC_SECRET)}`,
  };
}

export async function consumeVerificationToken(token: string): Promise<boolean> {
  if (!token || typeof token !== "string") return false;
  const { OTP_HMAC_SECRET } = getConfig();
  const encoded = verifySignature(token, OTP_HMAC_SECRET);
  if (!encoded) return false;

  let payload: VerificationPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as VerificationPayload;
  } catch {
    return false;
  }

  if (typeof payload.vId !== "string" || typeof payload.exp !== "number" || payload.exp <= Date.now()) {
    return false;
  }

  return consumeOnce(`vtoken:used:${payload.vId}`);
}
