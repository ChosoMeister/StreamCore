import { z } from "zod";
import { normalizeDigits, normalizeIranMobile } from "@/modules/auth/mobile";
import { verifyOtp } from "@/modules/auth/otp";
import { createSession, sanitizeReturnTo, setSessionCookie } from "@/modules/auth/session";
import { privateJson, requireCsrf } from "@/lib/http";

const verifySchema = z.object({
  mobile: z.string().min(1).max(32),
  code: z.string().min(4).max(12),
  returnTo: z.string().optional(),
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

  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return privateJson({ error: "Invalid input" }, 400);
  }

  const mobileE164 = normalizeIranMobile(parsed.data.mobile);
  if (!mobileE164) {
    return privateJson({ error: "Invalid mobile number" }, 400);
  }

  const normalizedCode = normalizeDigits(parsed.data.code).trim();
  const result = await verifyOtp(mobileE164, normalizedCode);

  if (!result.ok) {
    if (result.reason === "suspended") {
      return privateJson({ error: "Account is suspended" }, 403);
    }
    if (result.reason === "too_many_attempts") {
      return privateJson({ error: "Too many attempts" }, 429);
    }
    return privateJson({ error: "Invalid or expired code" }, 400);
  }

  const { token, expiresAt } = await createSession(result.user.id);
  await setSessionCookie(token, expiresAt);

  return privateJson({
    ok: true,
    isNewUser: result.isNewUser,
    returnTo: sanitizeReturnTo(parsed.data.returnTo),
    user: {
      id: result.user.id,
      username: result.user.username,
      firstName: result.user.firstName,
      lastName: result.user.lastName,
      role: result.user.role,
      profileCompleted: result.user.profileCompleted,
    },
  });
}
