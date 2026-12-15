import fs from "fs/promises";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { getConfig } from "@/lib/config";
import { privateJson, requireAdmin, requireCsrf } from "@/lib/http";

export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const db = getDb();
  const config = getConfig();
  const [row] = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);

  let storageHealthy = false;
  try {
    await fs.access(config.MEDIA_ROOT, fs.constants.R_OK);
    storageHealthy = true;
  } catch {
    storageHealthy = false;
  }

  return privateJson({
    settings: row ?? {
      id: 1,
      brandName: "Orchid Pharmed",
      theme: "light",
      accentColor: "#003b8e",
      logoKey: null,
      heroTitleId: null,
      localeDefault: "en",
    },
    health: {
      smsProvider: config.SMS_PROVIDER,
      smsConfigured:
        config.SMS_PROVIDER === "fake" ||
        Boolean(config.KAVENEGAR_API_KEY && (config.KAVENEGAR_TEMPLATE || config.KAVENEGAR_SENDER_NUMBER)),
      storageHealthy,
    },
  });
}

const patchSettingsSchema = z.object({
  brandName: z.string().trim().min(1).max(80).optional(),
  theme: z.enum(["light", "dark"]).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  logoKey: z.string().nullable().optional(),
  heroTitleId: z.string().uuid().nullable().optional(),
  localeDefault: z.enum(["fa", "en"]).optional(),
});

export async function PATCH(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = patchSettingsSchema.safeParse(body);
  if (!parsed.success) return privateJson({ error: "Invalid settings" }, 400);

  const db = getDb();
  await db.insert(settings).values({ id: 1 }).onConflictDoNothing();
  const [updated] = await db.update(settings).set(parsed.data).where(eq(settings.id, 1)).returning();
  return privateJson({ settings: updated });
}
