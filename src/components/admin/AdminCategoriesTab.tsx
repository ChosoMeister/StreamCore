"use client";

import { useEffect, useState } from "react";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { TextField } from "@/components/ui/Field";

interface Category {
  id: string;
  name: string;
  sort: number;
}

export function AdminCategoriesTab() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState("");
  const [sort, setSort] = useState(0);
  const [err, setErr] = useState("");

  async function load() {
    const res = await fetch("/api/admin/categories");
    if (res.ok) {
      const data = await res.json();
      setCategories(data.categories || []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const res = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, sort: Number(sort) }),
    });
    if (!res.ok) {
      const d = await res.json();
      setErr(d.error || "خطا");
      return;
    }
    setName("");
    await load();
  }

  async function handleDelete(id: string) {
    setErr("");
    const res = await fetch(`/api/admin/categories?id=${id}`, { method: "DELETE" });
    if (!res.ok) {
      const d = await res.json();
      setErr(d.error || "این دسته‌بندی در حال استفاده است و قابل حذف نیست.");
      return;
    }
    await load();
  }

  return (
    <div className="space-y-4">
      {err && <StatusMessage tone="error">{err}</StatusMessage>}
      <form onSubmit={handleAdd} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 flex flex-wrap gap-3 items-end">
        <TextField className="flex-1 min-w-48" label="نام دسته‌بندی" required value={name} onChange={(e) => setName(e.target.value)} />
        <TextField className="w-28" label="ترتیب" type="number" value={sort} onChange={(e) => setSort(Number(e.target.value))} />
        <button type="submit" className="rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] px-4 py-2 text-sm font-medium">
          افزودن
        </button>
      </form>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] text-[var(--muted)]">
              <th className="py-2 px-3 text-start">نام</th>
              <th className="py-2 px-3 text-start">ترتیب</th>
              <th className="py-2 px-3 text-start">عملیات</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.id} className="border-b border-[var(--border)] last:border-0">
                <td className="py-2 px-3">{c.name}</td>
                <td className="py-2 px-3">{c.sort}</td>
                <td className="py-2 px-3">
                  <button type="button" onClick={() => handleDelete(c.id)} className="text-xs text-red-500 hover:underline">
                    حذف
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
