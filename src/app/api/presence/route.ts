import { privateJson, requireAuth, requireCsrf } from "@/lib/http";
import { recordPresence } from "@/modules/reports/presence";

export async function POST(request: Request) {
  const error = requireCsrf(request);
  if (error) return error;
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;
  await recordPresence(auth.user.id);
  return privateJson({ ok: true });
}
