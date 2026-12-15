/**
 * Validates a stored relative media path and builds an X-Accel-Redirect URI
 * under /_private_media/ with each path segment UTF-8 URI-encoded once.
 */
export function buildXAccelRedirectPath(relativePath: string): string | null {
  if (!relativePath || relativePath.startsWith("/") || relativePath.includes("\\")) {
    return null;
  }
  // Reject control characters
  if (/[\x00-\x1f\x7f]/.test(relativePath)) {
    return null;
  }

  const segments = relativePath.split("/");
  const encodedSegments: string[] = [];
  for (const seg of segments) {
    if (!seg || seg === "." || seg === "..") {
      return null;
    }
    encodedSegments.push(encodeURIComponent(seg));
  }

  return `/_private_media/${encodedSegments.join("/")}`;
}
