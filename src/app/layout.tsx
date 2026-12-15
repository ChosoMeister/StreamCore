import { Presence } from "@/components/Presence";
import type { Metadata } from "next";
import { brandStyles } from "@/lib/appearance";
import { getSiteAppearance } from "@/lib/site-appearance";
import "./globals.css";

export const metadata: Metadata = {
  title: "Orchid Pharmed | سامانه ویدیوی ارکید فارمد",
  description: "پلتفرم خصوصی آموزش و ویدیوی ارکید فارمد",
  icons: { icon: "/orchid-logo.svg" },
  robots: { index: false, follow: false },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { locale, isDark, accentColor } = await getSiteAppearance();

  return (
    <html
      lang={locale}
      dir={locale === "fa" ? "rtl" : "ltr"}
      className={isDark ? "dark" : ""}
      style={accentColor ? brandStyles(accentColor) : undefined}
    >
      <body className="min-h-screen antialiased">
        <Presence />
        {children}
      </body>
    </html>
  );
}
