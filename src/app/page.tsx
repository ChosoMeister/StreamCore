import { redirect } from "next/navigation";
import { getCurrentUser } from "@/modules/auth/session";
import { HomeCatalog } from "@/components/HomeCatalog";
import { getSiteAppearance } from "@/lib/site-appearance";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const { locale } = await getSiteAppearance();

  return <HomeCatalog isAdmin={user.role === "admin"} locale={locale} />;
}
