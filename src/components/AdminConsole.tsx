"use client";

import { useState } from "react";
import { AdminContentManager } from "@/components/AdminContentManager";
import { AdminUsersTab } from "@/components/admin/AdminUsersTab";
import { AdminCategoriesTab } from "@/components/admin/AdminCategoriesTab";
import { AdminGrantsTab } from "@/components/admin/AdminGrantsTab";
import { AdminReportsTab } from "@/components/admin/AdminReportsTab";
import { AdminSettingsTab } from "@/components/admin/AdminSettingsTab";

type TabId = "content" | "users" | "categories" | "grants" | "reports" | "settings";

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
    <div className="space-y-6">
      <nav className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            aria-pressed={tab === t.id}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              tab === t.id
                ? "bg-[var(--primary)] text-[var(--primary-fg)]"
                : "border border-[var(--border)] hover:bg-[var(--card)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === "content" && <AdminContentManager />}
      {tab === "users" && <AdminUsersTab />}
      {tab === "categories" && <AdminCategoriesTab />}
      {tab === "grants" && <AdminGrantsTab />}
      {tab === "reports" && <AdminReportsTab />}
      {tab === "settings" && <AdminSettingsTab />}
    </div>
  );
}
