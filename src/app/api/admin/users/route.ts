import { z } from "zod";
import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { normalizeIranMobile } from "@/modules/auth/mobile";
import { privateJson, requireAdmin, requireCsrf } from "@/lib/http";

export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const db = getDb();
  const rows = await db.select().from(users).orderBy(desc(users.createdAt));
  return privateJson({ users: rows });
}

const createUserSchema = z.object({
  mobile: z.string().min(1),
  username: z.string().trim().min(3).max(32),
  firstName: z.string().trim().max(64).default(""),
  lastName: z.string().trim().max(64).default(""),
  adminApproved: z.boolean().default(true),
});

export async function POST(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) return privateJson({ error: "Invalid user data" }, 400);

  const mobileE164 = normalizeIranMobile(parsed.data.mobile);
  if (!mobileE164) return privateJson({ error: "Invalid Iranian mobile number" }, 400);

  const db = getDb();
  const [dup] = await db
    .select({ id: users.id })
    .from(users)
    .where(sql`${users.mobileE164} = ${mobileE164} OR lower(${users.username}) = lower(${parsed.data.username})`)
    .limit(1);
  if (dup) return privateJson({ error: "Mobile or username already exists" }, 409);

  const [created] = await db
    .insert(users)
    .values({
      mobileE164,
      username: parsed.data.username,
      firstName: parsed.data.firstName,
      lastName: parsed.data.lastName,
      role: "user",
      adminApproved: parsed.data.adminApproved,
      active: true,
      profileCompleted: Boolean(parsed.data.firstName && parsed.data.lastName),
    })
    .returning();

  return privateJson({ user: created }, 201);
}

const patchUserSchema = z.object({
  id: z.string().uuid(),
  firstName: z.string().trim().max(64).optional(),
  lastName: z.string().trim().max(64).optional(),
  active: z.boolean().optional(),
  adminApproved: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) return privateJson({ error: "Invalid user update" }, 400);

  const db = getDb();
  const updateValues: Partial<typeof users.$inferInsert> = {};
  if (parsed.data.firstName !== undefined) updateValues.firstName = parsed.data.firstName;
  if (parsed.data.lastName !== undefined) updateValues.lastName = parsed.data.lastName;
  if (parsed.data.active !== undefined) updateValues.active = parsed.data.active;
  if (parsed.data.adminApproved !== undefined) updateValues.adminApproved = parsed.data.adminApproved;

  const [updated] = await db.update(users).set(updateValues).where(eq(users.id, parsed.data.id)).returning();
  if (!updated) return privateJson({ error: "User not found" }, 404);
  return privateJson({ user: updated });
}
