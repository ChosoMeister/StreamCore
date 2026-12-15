import { getConfig } from "@/lib/config";

/**
 * CSRF check for state-changing requests: verifies Origin or Referer matches APP_ORIGIN.
 */
export function verifyCsrfOrigin(request: Pick<Request, "headers">): boolean {
  const config = getConfig();
  const expectedOrigin = new URL(config.APP_ORIGIN).origin;
  const allowedOrigins = new Set([expectedOrigin]);
  if (config.NODE_ENV === "development") {
    allowedOrigins.add("http://localhost:3000");
    allowedOrigins.add("http://localhost:8080");
    allowedOrigins.add("http://127.0.0.1:3000");
    allowedOrigins.add("http://127.0.0.1:8080");
  }

  const origin = request.headers.get("origin");
  if (origin) {
    return allowedOrigins.has(origin);
  }
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return allowedOrigins.has(new URL(referer).origin);
    } catch {
      return false;
    }
  }
  return false;
}
