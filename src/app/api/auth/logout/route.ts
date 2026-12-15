import { cookies } from "next/headers";
import { clearSessionCookie, revokeSessionByToken, SESSION_COOKIE_NAME } from "@/modules/auth/session";
import { privateJson, requireCsrf } from "@/lib/http";

export async function POST(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    await revokeSessionByToken(token);
  }
  await clearSessionCookie();
  return privateJson({ ok: true });
}
