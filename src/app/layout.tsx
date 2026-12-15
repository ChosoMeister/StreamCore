import type { Metadata } from "next";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import "./globals.css";
import type { Locale } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "StreamCore",
  description: "Private Video & Course Platform",
  robots: { index: false, follow: false },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get("sc_locale")?.value;
  const locale: Locale = localeCookie === "en" ? "en" : "fa";
  const themeCookie = cookieStore.get("sc_theme")?.value;
  const isDark = themeCookie === "dark";

  let accentColor: string | undefined;
  try {
    const db = getDb();
    const [row] = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
    if (row?.accentColor && /^#[0-9a-fA-F]{6}$/.test(row.accentColor)) {
      accentColor = row.accentColor;
    }
  } catch {
    // Fallback to CSS default when DB is unavailable during static build
  }

  return (
    <html
      lang={locale}
      dir={locale === "fa" ? "rtl" : "ltr"}
      className={isDark ? "dark" : ""}
      style={accentColor ? ({ ["--accent" as string]: accentColor } as React.CSSProperties) : undefined}
    >
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
