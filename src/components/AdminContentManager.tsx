"use client";

import { useEffect, useState } from "react";

interface AdminTitle {
  id: string;
  slug: string;
  kind: "course" | "single";
  title: string;
  accessMode: "all" | "admin_approved" | "selected";
  publishedAt: string | null;
}

interface ScannedEntry {
  previewId: string;
  relativePath: string;
  chapterLabel?: string;
  label: string;
  category: "new" | "unchanged" | "changed" | "missing" | "unsupported";
  reason?: string;
}

export function AdminContentManager() {
  const [titles, setTitles] = useState<AdminTitle[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [accessMode, setAccessMode] = useState<"all" | "admin_approved" | "selected">("all");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const [scanMode, setScanMode] = useState<"course" | "singles" | null>(null);
  const [scanTitleId, setScanTitleId] = useState<string | undefined>(undefined);
  const [scanEntries, setScanEntries] = useState<ScannedEntry[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  async function loadTitles() {
    const res = await fetch("/api/admin/titles");
    if (res.ok) {
      const data = await res.json();
      setTitles(data.titles || []);
    }
  }

  useEffect(() => {
    loadTitles();
  }, []);

  async function handleCreateCourse(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/titles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle,
          slug: newSlug,
          kind: "course",
          accessMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "خطا در ایجاد دوره");
        return;
      }
      setNewTitle("");
      setNewSlug("");
      setStatusMsg(`دوره «${data.title.title}» ساخته شد. حالا دکمه «اسکن پوشه» را بزنید.`);
      await loadTitles();
    } finally {
      setLoading(false);
    }
  }

  async function handleScan(mode: "course" | "singles", titleId?: string) {
    setErrorMsg("");
    setStatusMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, titleId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "خطا در اسکن پوشه");
        return;
      }
      const entries: ScannedEntry[] = data.entries || [];
      setScanMode(mode);
      setScanTitleId(titleId);
      setScanEntries(entries);
      const actionable = entries
        .filter((e) => e.category === "new" || e.category === "changed" || e.category === "missing")
        .map((e) => e.previewId);
      setSelectedIds(new Set(actionable));
      if (entries.length === 0) {
        setStatusMsg("هیچ فایل MP4 در این مسیر پیدا نشد.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCommitImport() {
    if (!scanMode || selectedIds.size === 0) return;
    setErrorMsg("");
    setStatusMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: scanMode,
          titleId: scanTitleId,
          selectedPreviewIds: Array.from(selectedIds),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "خطا در ورود فایل‌ها");
        return;
      }
      setStatusMsg(
        `ورود انجام شد: ${data.imported} مورد جدید، ${data.updated} به‌روزرسانی، ${data.markedMissing} مفقود.`
      );
      setScanEntries([]);
      await loadTitles();
    } finally {
      setLoading(false);
    }
  }

  async function handleTogglePublish(t: AdminTitle) {
    setErrorMsg("");
    setStatusMsg("");
    const publish = !t.publishedAt;
    const res = await fetch("/api/admin/titles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: t.id, publish, publishItems: publish }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || "خطا در تغییر وضعیت انتشار");
      return;
    }
    setStatusMsg(publish ? `«${t.title}» منتشر شد.` : `انتشار «${t.title}» لغو شد.`);
    await loadTitles();
  }

  const categoryBadge: Record<ScannedEntry["category"], string> = {
    new: "جدید",
    unchanged: "بدون تغییر",
    changed: "تغییریافته",
    missing: "مفقود",
    unsupported: "پشتیبانی‌نشده",
  };

  return (
    <section className="space-y-6">
      {errorMsg && (
        <div className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 px-4 py-2 text-sm text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2 text-sm text-emerald-700 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* فرم ساخت دوره جدید */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-base">ساخت دوره جدید و اسکن پوشه</h2>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleScan("singles")}
            className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm hover:bg-[var(--bg)]"
          >
            اسکن ویدیوهای مستقل (singles/)
          </button>
        </div>

        <form onSubmit={handleCreateCourse} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs mb-1">عنوان دوره</label>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="مثلاً: اصول بازاریابی"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs mb-1">شناسه پوشه (slug انگلیسی)</label>
            <input
              type="text"
              dir="ltr"
              required
              pattern="[a-zA-Z0-9_-]+"
              value={newSlug}
              onChange={(e) => setNewSlug(e.target.value)}
              placeholder="marketing"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs mb-1">سطح دسترسی</label>
            <select
              value={accessMode}
              onChange={(e) => setAccessMode(e.target.value as "all" | "admin_approved" | "selected")}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            >
              <option value="all">همه کاربران</option>
              <option value="admin_approved">تأییدشده توسط مدیر</option>
              <option value="selected">افراد منتخب</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-2 text-sm font-medium"
          >
            ایجاد پیش‌نویس دوره
          </button>
        </form>
      </div>

      {/* فهرست دوره‌ها و ویدیوها */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
        <h2 className="font-bold text-base">محتواها</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-start">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                <th className="py-2 px-3 text-start">عنوان</th>
                <th className="py-2 px-3 text-start">مسیر پوشه</th>
                <th className="py-2 px-3 text-start">وضعیت</th>
                <th className="py-2 px-3 text-start">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {titles.map((t) => (
                <tr key={t.id} className="border-b border-[var(--border)] last:border-0">
                  <td className="py-2 px-3 font-medium">{t.title}</td>
                  <td className="py-2 px-3 text-xs text-[var(--muted)]" dir="ltr">
                    {t.kind === "course" ? `courses/${t.slug}/` : "singles/"}
                  </td>
                  <td className="py-2 px-3">
                    {t.publishedAt ? (
                      <span className="text-emerald-600 dark:text-emerald-400">منتشرشده</span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400">پیش‌نویس</span>
                    )}
                  </td>
                  <td className="py-2 flex flex-wrap gap-2">
                    {t.kind === "course" && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleScan("course", t.id)}
                        className="rounded-md border border-[var(--border)] px-2.5 py-1 text-xs hover:bg-[var(--bg)]"
                      >
                        اسکن پوشه
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleTogglePublish(t)}
                      className="rounded-md bg-[var(--accent)] text-[var(--accent-fg)] px-2.5 py-1 text-xs"
                    >
                      {t.publishedAt ? "لغو انتشار" : "انتشار"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* پیش‌نمایش اسکن */}
      {scanEntries.length > 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base">پیش‌نمایش اسکن ({scanEntries.length} مورد)</h2>
            <button
              type="button"
              disabled={loading || selectedIds.size === 0}
              onClick={handleCommitImport}
              className="rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              تأیید و ورود ({selectedIds.size})
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                  <th className="py-2">انتخاب</th>
                  <th className="py-2 text-start">فصل / عنوان</th>
                  <th className="py-2 text-start">مسیر</th>
                  <th className="py-2 text-start">وضعیت</th>
                  <th className="py-2 text-start">توضیح</th>
                </tr>
              </thead>
              <tbody>
                {scanEntries.map((e) => {
                  const selectable =
                    e.category === "new" || e.category === "changed" || e.category === "missing";
                  return (
                    <tr key={e.previewId} className="border-b border-[var(--border)] last:border-0">
                      <td className="py-2">
                        {selectable && (
                          <input
                            type="checkbox"
                            checked={selectedIds.has(e.previewId)}
                            onChange={(ev) => {
                              const next = new Set(selectedIds);
                              if (ev.target.checked) next.add(e.previewId);
                              else next.delete(e.previewId);
                              setSelectedIds(next);
                            }}
                          />
                        )}
                      </td>
                      <td className="py-2">
                        {e.chapterLabel ? `${e.chapterLabel} / ` : ""}
                        {e.label}
                      </td>
                      <td className="py-2 text-[var(--muted)]" dir="ltr">
                        {e.relativePath}
                      </td>
                      <td className="py-2">{categoryBadge[e.category]}</td>
                      <td className="py-2 text-red-500">{e.reason || ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
