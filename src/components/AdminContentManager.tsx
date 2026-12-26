"use client";

import { useEffect, useRef, useState } from "react";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { Field, TextField } from "@/components/ui/Field";

interface AdminTitle {
  id: string;
  slug: string;
  kind: "course" | "single";
  title: string;
  description: string;
  coverKey: string | null;
  accessMode: "all" | "admin_approved" | "selected";
  publishedAt: string | null;
}

interface AdminItem {
  id: string;
  label: string;
  description: string;
  sort: number;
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

  const [editingTitle, setEditingTitle] = useState<AdminTitle | null>(null);
  const [editDesc, setEditDesc] = useState("");
  const [editItems, setEditItems] = useState<AdminItem[]>([]);
  const [itemFilter, setItemFilter] = useState("");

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
      setScanningId(null);
    }
  }

  const [scanningId, setScanningId] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  async function handleScan(mode: "course" | "singles", titleId?: string) {
    setErrorMsg("");
    setStatusMsg("");
    setLoading(true);
    setScanningId(titleId ?? "singles");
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
      } else {
        setTimeout(() => previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
      }
    } finally {
      setLoading(false);
      setScanningId(null);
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
      setScanningId(null);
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

  async function openEdit(t: AdminTitle) {
    setEditingTitle(t);
    setEditDesc(t.description || "");
    const res = await fetch(`/api/admin/items?titleId=${t.id}`);
    if (res.ok) {
      const data = await res.json();
      setEditItems(data.items || []);
    } else {
      setEditItems([]);
    }
  }

  async function handleSaveTitleDetails(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTitle) return;
    setErrorMsg("");
    setStatusMsg("");
    const res = await fetch("/api/admin/titles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: editingTitle.id, description: editDesc }),
    });
    if (!res.ok) {
      setErrorMsg("خطا در ذخیره توضیحات دوره");
      return;
    }
    setStatusMsg("توضیحات دوره ذخیره شد.");
    await loadTitles();
  }

  async function handleUploadCover(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !editingTitle) return;
    setErrorMsg("");
    setStatusMsg("");
    const fd = new FormData();
    fd.append("file", file);
    const upRes = await fetch("/api/admin/assets", { method: "POST", body: fd });
    const upData = await upRes.json();
    if (!upRes.ok) {
      setErrorMsg(upData.error || "خطا در آپلود تصویر");
      return;
    }
    const patchRes = await fetch("/api/admin/titles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: editingTitle.id, coverKey: upData.key }),
    });
    if (patchRes.ok) {
      setEditingTitle({ ...editingTitle, coverKey: upData.key });
      setStatusMsg("بنر/کاور دوره با موفقیت ذخیره شد.");
      await loadTitles();
    }
  }

  async function handleSaveItemDescription(item: AdminItem) {
    setErrorMsg("");
    setStatusMsg("");
    const res = await fetch("/api/admin/items", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, description: item.description }),
    });
    if (!res.ok) {
      setErrorMsg("خطا در ذخیره توضیحات قسمت");
      return;
    }
    setStatusMsg(`توضیحات «${item.label}» ذخیره شد.`);
  }

  async function handleDeleteTitle(t: AdminTitle) {
    if (!window.confirm(`آیا از حذف «${t.title}» مطمئن هستید؟ (فایل‌های روی دیسک دست‌نخورده می‌مانند)`)) {
      return;
    }
    setErrorMsg("");
    setStatusMsg("");
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/titles?id=${t.id}`, { method: "DELETE" });
      if (!res.ok) {
        setErrorMsg("خطا در حذف دوره");
        return;
      }
      if (editingTitle?.id === t.id) setEditingTitle(null);
      setStatusMsg(`«${t.title}» حذف شد.`);
      await loadTitles();
    } finally {
      setLoading(false);
      setScanningId(null);
    }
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
      {errorMsg && <StatusMessage tone="error">{errorMsg}</StatusMessage>}
      {statusMsg && <StatusMessage tone="success">{statusMsg}</StatusMessage>}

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
          <TextField
            label="عنوان دوره"
            required
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="مثلاً: اصول بازاریابی"
          />
          <TextField
            label="شناسه پوشه (slug انگلیسی)"
            dir="ltr"
            required
            pattern={String.raw`[a-zA-Z0-9_\-]+`}
            value={newSlug}
            onChange={(e) => setNewSlug(e.target.value)}
            placeholder="marketing"
          />
          <Field label="سطح دسترسی">
            {(control) => (
              <select
                {...control}
                value={accessMode}
                onChange={(e) => setAccessMode(e.target.value as AdminTitle["accessMode"])}
              >
                <option value="all">همه کاربران</option>
                <option value="admin_approved">تأییدشده توسط مدیر</option>
                <option value="selected">افراد منتخب</option>
              </select>
            )}
          </Field>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] px-4 py-2 text-sm font-medium"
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
                        {scanningId === t.id ? "در حال اسکن..." : "اسکن پوشه"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => openEdit(t)}
                      className="rounded-md border border-[var(--border)] px-2.5 py-1 text-xs hover:bg-[var(--bg)]"
                    >
                      ویرایش / کاور
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleTogglePublish(t)}
                      className="rounded-md bg-[var(--primary)] text-[var(--primary-fg)] px-2.5 py-1 text-xs"
                    >
                      {t.publishedAt ? "لغو انتشار" : "انتشار"}
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleDeleteTitle(t)}
                      className="rounded-md border border-red-400/50 text-red-500 px-2.5 py-1 text-xs hover:bg-red-500/10"
                    >
                      حذف
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* پنل ویرایش کاور، توضیحات دوره و اپیزودها */}
      {editingTitle && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 md:p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
            <div>
              <h2 dir="auto" className="font-bold text-base">ویرایش: {editingTitle.title}</h2>
              <p className="text-xs text-[var(--muted)] mt-0.5">تنظیم تصویر بنر، توضیحات دوره و توضیحات هر قسمت</p>
            </div>
            <button
              type="button"
              onClick={() => setEditingTitle(null)}
              className="rounded-lg border border-[var(--border)] px-3.5 py-1.5 text-xs font-medium hover:bg-[var(--bg)]"
            >
              بستن
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div className="space-y-3">
              <span className="block text-xs font-medium">تصویر بنر / کاور (PNG, JPEG, WebP - حداکثر ۵ مگابایت)</span>
              <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--border)] bg-[var(--bg)] p-6 text-center cursor-pointer hover:border-[var(--primary)] transition">
                <span className="text-sm font-medium text-[var(--primary)]">انتخاب تصویر بنر / کاور</span>
                <span className="text-xs text-[var(--muted)]">برای آپلود کلیک کنید</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleUploadCover}
                  className="sr-only"
                />
              </label>
              {editingTitle.coverKey && (
                <img
                  src={`/api/assets/${editingTitle.coverKey}`}
                  alt={editingTitle.title}
                  className="h-36 w-full max-w-xs rounded-xl object-cover border border-[var(--border)]"
                />
              )}
            </div>

            <form onSubmit={handleSaveTitleDetails} className="space-y-3">
              <label className="block text-xs font-medium">توضیحات دوره</label>
              <textarea
                rows={5}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                placeholder="توضیحات دوره را اینجا بنویسید..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] px-4 py-2 text-xs font-medium"
              >
                ذخیره توضیحات دوره
              </button>
            </form>
          </div>

          {editItems.length > 0 && (
            <div className="space-y-4 border-t border-[var(--border)] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-bold text-sm">توضیحات قسمت‌ها ({editItems.length})</h3>
                <input
                  type="search"
                  value={itemFilter}
                  onChange={(e) => setItemFilter(e.target.value)}
                  placeholder="جست‌وجو در قسمت‌ها..."
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs w-56"
                />
              </div>
              <div className="space-y-3 max-h-96 overflow-y-auto pe-1">
                {editItems
                  .filter((it) => !itemFilter.trim() || it.label.toLowerCase().includes(itemFilter.trim().toLowerCase()))
                  .map((it) => (
                    <div key={it.id} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-2.5">
                      <div dir="auto" className="text-xs font-semibold">{it.label}</div>
                      <textarea
                        rows={2}
                        value={it.description}
                        onChange={(e) =>
                          setEditItems((prev) =>
                            prev.map((row) => (row.id === it.id ? { ...row, description: e.target.value } : row))
                          )
                        }
                        placeholder="توضیحات این قسمت (زیر ویدیو نمایش داده می‌شود)..."
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] p-2.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveItemDescription(it)}
                        className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3.5 py-1.5 text-xs font-medium hover:border-[var(--primary)]"
                      >
                        ذخیره توضیح قسمت
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* پیش‌نمایش اسکن */}
      {scanEntries.length > 0 && (
        <div ref={previewRef} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base">پیش‌نمایش اسکن ({scanEntries.length} مورد)</h2>
            <button
              type="button"
              disabled={loading || selectedIds.size === 0}
              onClick={handleCommitImport}
              className="rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] px-4 py-2 text-sm font-medium disabled:opacity-50"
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
                            aria-label={`انتخاب ${e.relativePath}`}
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
