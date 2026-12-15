import crypto from "node:crypto";

export const SESSION_COOKIE_NAME = "sc_session";

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
