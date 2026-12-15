import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/modules/auth/session";
import { getSiteAppearance } from "@/lib/site-appearance";
import { getMessages } from "@/lib/i18n";
import { TitlePlayerView } from "@/components/TitlePlayerView";

export default async function CoursePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    const { slug } = await params;
    redirect(`/login?returnTo=${encodeURIComponent(`/course/${slug}`)}`);
  }

  const { locale } = await getSiteAppearance();
  return (
    <Suspense fallback={<div className="p-6" role="status">{getMessages(locale).loading}</div>}>
      <TitlePlayerView locale={locale} kind="course" />
    </Suspense>
  );
}
