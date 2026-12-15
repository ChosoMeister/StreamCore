import { z } from "zod";
import { and, eq, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { privateJson, requireAuth, requireCsrf } from "@/lib/http";

const profileSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9_.-]+$/, "Username may only contain letters, numbers, _, ., -"),
  firstName: z.string().trim().min(1).max(64),
  lastName: z.string().trim().min(1).max(64),
});

export async function POST(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth();
  if ("response" in auth) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return privateJson({ error: "Invalid JSON" }, 400);
  }

  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) {
    return privateJson({ error: "Invalid profile data", issues: parsed.error.flatten() }, 400);
  }

  const db = getDb();
  const [conflict] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(sql`lower(${users.username}) = lower(${parsed.data.username})`, ne(users.id, auth.user.id)))
    .limit(1);

  if (conflict) {
    return privateJson({ error: "Username is already taken" }, 409);
  }

  const [updated] = await db
    .update(users)
    .set({
      username: parsed.data.username,
      firstName: parsed.data.firstName,
      lastName: parsed.data.lastName,
      profileCompleted: true,
    })
    .where(eq(users.id, auth.user.id))
    .returning();

  return privateJson({
    ok: true,
    user: {
      id: updated.id,
      username: updated.username,
      firstName: updated.firstName,
      lastName: updated.lastName,
      profileCompleted: updated.profileCompleted,
    },
  });
}
