import { z } from "zod";
import { getClientIp, privateJson, requireCsrf } from "@/lib/http";
import { logSecurityEvent } from "@/lib/audit-log";
import { verifyPowChallenge } from "@/modules/auth/human-verify";

const verifySchema = z.object({
  challenge_id: z.string().min(10).max(512),
  nonce: z.number().int().min(0),
  elapsed_ms: z.number().min(0).default(0),
  honeypot: z.string().max(128).optional().default(""),
});

export async function POST(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;

  const body = await request.json().catch(() => null);
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return privateJson({ error: "Invalid challenge payload" }, 400);
  }

  const result = await verifyPowChallenge({
    challengeId: parsed.data.challenge_id,
    nonce: parsed.data.nonce,
    elapsedMs: parsed.data.elapsed_ms,
    honeypot: parsed.data.honeypot,
  });

  if (!result.ok) {
    logSecurityEvent("auth.human_verify_failed", {
      clientIp: getClientIp(request),
      reason: result.reason,
    });
    return privateJson({ error: "Human verification failed. Please retry." }, 400);
  }

  return privateJson(
    {
      status: "success",
      verification_token: result.verificationToken,
      expires_in: 180,
    },
    200
  );
}
