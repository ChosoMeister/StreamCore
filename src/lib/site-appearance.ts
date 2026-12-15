import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import type { Locale } from "@/lib/i18n";

export const getSiteAppearance = cache(async () => {
  const cookieStore = await cookies();
  const preferredLocale = cookieStore.get("sc_locale")?.value;
  let stored: { brandName: string; logoKey: string | null; accentColor: string; localeDefault: string } | undefined;

  try {
    [stored] = await getDb()
      .select({ brandName: settings.brandName, logoKey: settings.logoKey, accentColor: settings.accentColor, localeDefault: settings.localeDefault })
      .from(settings)
      .where(eq(settings.id, 1))
      .limit(1);
  } catch {
    // Keep the default appearance available during build or database downtime.
  }

  const locale: Locale = preferredLocale === "en" || preferredLocale === "fa"
    ? preferredLocale
    : stored?.localeDefault === "fa" ? "fa" : "en";

  return {
    locale,
    brandName: stored?.brandName,
    logo: stored?.logoKey,
    isDark: cookieStore.get("sc_theme")?.value === "dark",
    accentColor: stored?.accentColor,
  };
});
