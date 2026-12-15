import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/modules/auth/session";
import { HomeCatalog } from "@/components/HomeCatalog";
import type { Locale } from "@/lib/i18n";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const cookieStore = await cookies();
  const locale: Locale = cookieStore.get("sc_locale")?.value === "en" ? "en" : "fa";

  return <HomeCatalog isAdmin={user.role === "admin"} locale={locale} />;
}
