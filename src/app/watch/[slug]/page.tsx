import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/modules/auth/session";
import { TitlePlayerView } from "@/components/TitlePlayerView";

export default async function WatchPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    const { slug } = await params;
    redirect(`/login?returnTo=${encodeURIComponent(`/watch/${slug}`)}`);
  }

  return (
    <Suspense fallback={<div className="p-6">Loading...</div>}>
      <TitlePlayerView />
    </Suspense>
  );
}
