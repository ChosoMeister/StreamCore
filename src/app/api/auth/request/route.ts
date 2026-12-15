import { z } from "zod";
import { getConfig } from "@/lib/config";
import { consumeVerificationToken } from "@/modules/auth/human-verify";
import { normalizeIranMobile } from "@/modules/auth/mobile";
import { OTP_RESEND_DELAY_SECONDS, requestOtp } from "@/modules/auth/otp";
import { getClientIp, privateJson, requireCsrf } from "@/lib/http";
import { logSecurityEvent } from "@/lib/audit-log";

const requestSchema = z.object({
  mobile: z.string().min(1).max(32),
  verificationToken: z.string().min(10).max(512).optional(),
});

export async function POST(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return privateJson({ error: "Invalid JSON" }, 400);
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return privateJson({ error: "Invalid mobile number" }, 400);
  }

  const mobileE164 = normalizeIranMobile(parsed.data.mobile);
  if (!mobileE164) {
    return privateJson({ error: "Invalid Iranian mobile number" }, 400);
  }

  const clientIp = getClientIp(request);
  const { NODE_ENV } = getConfig();
  if (NODE_ENV !== "test" || parsed.data.verificationToken !== undefined) {
    const verified =
      typeof parsed.data.verificationToken === "string" &&
      (await consumeVerificationToken(parsed.data.verificationToken));
    if (!verified) {
      logSecurityEvent("auth.human_verify_failed", { clientIp });
      return privateJson({ error: "Verification expired. Please verify again.", code: "CAPTCHA_INVALID" }, 400);
    }
  }

  const result = await requestOtp(mobileE164, clientIp);

  if (!result.ok) {
    logSecurityEvent("auth.otp_request_denied", { clientIp, reason: result.reason });
    if (result.reason === "resend_wait") {
      return privateJson(
        { error: "Please wait before requesting a new code", retryAfterSec: result.retryAfterSec },
        429
      );
    }
    if (result.reason === "rate_limited" || result.reason === "budget_exceeded") {
      return privateJson({ error: "Too many requests" }, 429);
    }
    return privateJson({ error: "Failed to send verification code" }, 502);
  }

  logSecurityEvent("auth.otp_requested", { clientIp });
  return privateJson({ ok: true, retryAfterSec: OTP_RESEND_DELAY_SECONDS });
}
