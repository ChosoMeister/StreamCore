import { privateJson, requireAuth } from "@/lib/http";

export async function GET() {
  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  return privateJson({
    user: {
      id: auth.user.id,
      username: auth.user.username,
      firstName: auth.user.firstName,
      lastName: auth.user.lastName,
      role: auth.user.role,
      adminApproved: auth.user.adminApproved,
      profileCompleted: auth.user.profileCompleted,
    },
  });
}
