import { titles, users } from "@/db/schema";

export type UserRecord = typeof users.$inferSelect;
export type TitleRecord = typeof titles.$inferSelect;

/**
 * Single server-side access policy for lists, metadata, thumbnails, playback,
 * progress, and favorites.
 */
export function canAccessTitle(
  user: Pick<UserRecord, "role" | "active" | "adminApproved"> | null | undefined,
  title: Pick<TitleRecord, "accessMode" | "publishedAt">,
  hasExplicitGrant: boolean
): boolean {
  if (!user || !user.active) {
    return false;
  }

  // Admins can preview drafts and access all titles
  if (user.role === "admin") {
    return true;
  }

  // Regular users can only access published titles
  if (!title.publishedAt) {
    return false;
  }

  switch (title.accessMode) {
    case "all":
      return true;
    case "admin_approved":
      return user.adminApproved === true;
    case "selected":
      return hasExplicitGrant === true;
    default:
      return false;
  }
}
