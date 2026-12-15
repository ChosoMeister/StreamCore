import { redirect } from "next/navigation";
import { Users, Library, CirclePlay, FileWarning, ArrowUpLeft } from "lucide-react";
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
    <main lang="fa" dir="rtl" className="dashboard min-h-screen bg-[var(--bg)] p-4 md:p-6 max-w-7xl mx-auto space-y-6">
      <header className="flex items-center justify-between border-b border-[var(--border)] pb-4">
        <h1 className="text-xl font-bold md:text-2xl">پنل مدیریت</h1>
        <Link href="/" className="flex items-center gap-2 text-sm text-[var(--accent)] hover:underline">
          مشاهده سایت <ArrowUpLeft size={16} />
        </Link>
      </header>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "کاربران", value: userCount, Icon: Users },
          { label: "آثار منتشرشده", value: publishedCount, Icon: Library },
          { label: "پخش‌ها", value: playCount, Icon: CirclePlay },
          { label: "فایل‌های مفقود", value: missingCount, Icon: FileWarning },
        ].map(({ label, value, Icon }) => (
          <div key={label} className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <div className="flex items-center justify-between gap-1 text-sm text-[var(--muted)]">
              {label}
              <Icon aria-hidden="true" className="text-[var(--accent)]" size={19} />
            </div>
            <div className="mt-2 text-2xl font-bold">{value.toLocaleString("fa")}</div>
          </div>
        ))}
      </section>

      <AdminConsole />
    </main>
  );
}
