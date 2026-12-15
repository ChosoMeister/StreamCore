import { redirect } from "next/navigation";
import Link from "next/link";
import { count, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import { media, plays, titles, users } from "@/db/schema";
import { getCurrentUser } from "@/modules/auth/session";
import { AdminConsole } from "@/components/AdminConsole";

export default async function AdminDashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?returnTo=/admin");
  if (user.role !== "admin") redirect("/");

  const db = getDb();
  const [{ value: userCount }] = await db.select({ value: count() }).from(users);
  const [{ value: publishedCount }] = await db
    .select({ value: count() })
    .from(titles)
    .where(isNotNull(titles.publishedAt));
  const [{ value: playCount }] = await db.select({ value: count() }).from(plays);
  const [{ value: missingCount }] = await db
    .select({ value: count() })
    .from(media)
    .where(eq(media.status, "unavailable"));

  return (
    <main className="min-h-screen bg-[var(--bg)] p-4 md:p-6 max-w-6xl mx-auto space-y-6">
      <header className="flex items-center justify-between border-b border-[var(--border)] pb-4">
        <h1 className="text-2xl font-bold">پنل مدیریت StreamCore</h1>
        <Link href="/" className="text-sm text-[var(--accent)] hover:underline">
          مشاهده سایت
        </Link>
      </header>

      <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="text-xs text-[var(--muted)]">کاربران</div>
          <div className="text-2xl font-bold mt-1">{userCount}</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="text-xs text-[var(--muted)]">آثار</div>
          <div className="text-2xl font-bold mt-1">{publishedCount}</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="text-xs text-[var(--muted)]">پخش‌ها</div>
          <div className="text-2xl font-bold mt-1">{playCount}</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="text-xs text-[var(--muted)]">فایل‌های مفقود</div>
          <div className="text-2xl font-bold mt-1">{missingCount}</div>
        </div>
      </section>

      <AdminConsole />
    </main>
  );
}
