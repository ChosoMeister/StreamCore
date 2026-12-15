import { NextResponse } from "next/server";
import { getCurrentUser, AuthUser, verifyCsrfOrigin } from "@/modules/auth/session";

export function privateJson<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
    },
  });
}

export function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    return xff.split(",")[0].trim();
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "127.0.0.1";
}

export async function requireAuth(): Promise<{ user: AuthUser } | { response: NextResponse }> {
  const user = await getCurrentUser();
  if (!user) {
    return { response: privateJson({ error: "Unauthorized" }, 401) };
  }
  return { user };
}

export async function requireAdmin(): Promise<{ user: AuthUser } | { response: NextResponse }> {
  const auth = await requireAuth();
  if ("response" in auth) return auth;
  if (auth.user.role !== "admin") {
    return { response: privateJson({ error: "Not found" }, 404) };
  }
  return auth;
}

export function requireCsrf(request: Request): NextResponse | null {
  if (!verifyCsrfOrigin(request)) {
    return privateJson({ error: "Invalid origin" }, 403);
  }
  return null;
}
