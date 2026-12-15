"use client";

import { Library, Users, Tags, KeyRound, ChartColumn, Settings } from "lucide-react";
import { useState } from "react";
import { AdminContentManager } from "@/components/AdminContentManager";
import { AdminUsersTab } from "@/components/admin/AdminUsersTab";
import { AdminCategoriesTab } from "@/components/admin/AdminCategoriesTab";
import { AdminGrantsTab } from "@/components/admin/AdminGrantsTab";
import { AdminReportsTab } from "@/components/admin/AdminReportsTab";
import { AdminSettingsTab } from "@/components/admin/AdminSettingsTab";

type TabId = "content" | "users" | "categories" | "grants" | "reports" | "settings";

const icons = { content: Library, users: Users, categories: Tags, grants: KeyRound, reports: ChartColumn, settings: Settings };

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "content", label: "محتوا و اسکن" },
  { id: "users", label: "کاربران و اکسل" },
  { id: "categories", label: "دسته‌بندی‌ها" },
  { id: "grants", label: "دسترسی‌ها" },
  { id: "reports", label: "گزارش‌ها" },
  { id: "settings", label: "ظاهر و تنظیمات" },
];

export function AdminConsole() {
  const [tab, setTab] = useState<TabId>("content");

  return (
    <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <nav aria-label="بخش‌های مدیریت" className="grid grid-cols-2 gap-1 self-start sm:grid-cols-3 lg:sticky lg:top-6 lg:grid-cols-1">
        {TABS.map((t) => {
          const Icon = icons[t.id];
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-pressed={tab === t.id}
              className={`flex min-h-11 items-center gap-2 rounded-xl px-2 text-xs sm:px-3 sm:text-sm font-medium transition ${
                tab === t.id
                  ? "bg-[var(--primary)] text-[var(--primary-fg)]"
                  : "text-[var(--muted)] hover:bg-[var(--card)]"
              }`}
            >
              <Icon size={18} aria-hidden="true" /> {t.label}
            </button>
          );
        })}
      </nav>

      <div className="min-w-0">
        {tab === "content" && <AdminContentManager />}
        {tab === "users" && <AdminUsersTab />}
        {tab === "categories" && <AdminCategoriesTab />}
        {tab === "grants" && <AdminGrantsTab />}
        {tab === "reports" && <AdminReportsTab />}
        {tab === "settings" && <AdminSettingsTab />}
      </div>
    </div>
  );
}
