import { eq } from "drizzle-orm";
import { getDb, closeDb } from "../src/db";
import { users, settings } from "../src/db/schema";
import { normalizeIranMobile } from "../src/modules/auth/mobile";

function parseArgs(argv: string[]): Record<string, string> {
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--") && i + 1 < argv.length) {
      args[arg.slice(2)] = argv[i + 1];
      i++;
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const rawMobile = args["mobile"];
  const username = args["username"] || "admin";
  const firstName = args["first-name"] || "Admin";
  const lastName = args["last-name"] || "User";

  if (!rawMobile) {
    console.error("Usage: pnpm db:bootstrap-admin --mobile <09XXXXXXXXX> [--username admin] [--first-name Admin] [--last-name User]");
    process.exit(1);
  }

  const mobileE164 = normalizeIranMobile(rawMobile);
  if (!mobileE164) {
    console.error("Invalid Iranian mobile number:", rawMobile);
    process.exit(1);
  }

  const db = getDb();
  try {
    const [existing] = await db
      .select()
      .from(users)
      .where(eq(users.mobileE164, mobileE164))
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(users)
        .set({
          role: "admin",
          active: true,
          adminApproved: true,
          profileCompleted: true,
          verifiedAt: existing.verifiedAt ?? new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();
      console.log(`Promoted existing user ${updated.username} (${updated.mobileE164}) to admin.`);
    } else {
      const [created] = await db
        .insert(users)
        .values({
          mobileE164,
          username,
          firstName,
          lastName,
          role: "admin",
          adminApproved: true,
          active: true,
          profileCompleted: true,
          verifiedAt: new Date(),
        })
        .returning();
      console.log(`Created admin user ${created.username} (${created.mobileE164}).`);
    }

    // Ensure singleton settings row exists
    await db
      .insert(settings)
      .values({ id: 1 })
      .onConflictDoNothing();
  } finally {
    await closeDb();
  }
}

main().catch((err) => {
  console.error("Bootstrap failed:", err);
  process.exit(1);
});
