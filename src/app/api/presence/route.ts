import { cookies } from "next/headers";
import { privateJson, requireCsrf } from "@/lib/http";
import { SESSION_COOKIE_NAME } from "@/modules/auth/session-token";
import { recordPresence } from "@/modules/reports/presence";

export async function POST(request: Request) {
  const error = requireCsrf(request);
  if (error) return error;
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!await recordPresence(token)) return privateJson({ error: "Unauthorized" }, 401);
  return privateJson({ ok: true });
}
