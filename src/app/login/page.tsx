import { Suspense } from "react";
import { LoginForm } from "@/components/LoginForm";
import { getSiteAppearance } from "@/lib/site-appearance";

export default async function LoginPage() {
  const { locale } = await getSiteAppearance();
  return (
    <Suspense>
      <LoginForm locale={locale} />
    </Suspense>
  );
}
