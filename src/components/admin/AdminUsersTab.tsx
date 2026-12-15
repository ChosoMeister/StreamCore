"use client";

import { useEffect, useState } from "react";

interface AdminUser {
  id: string;
  mobileE164: string;
  username: string;
  firstName: string;
  lastName: string;
  role: "admin" | "user";
  adminApproved: boolean;
  active: boolean;
}

interface ExcelPreviewRow {
  rowNumber: number;
  mobileRaw: string;
  mobileE164: string | null;
  username: string;
  firstName: string;
  lastName: string;
  contentSlug: string;
  status: "valid" | "error";
  errors: string[];
}

export function AdminUsersTab() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [mobile, setMobile] = useState("");
  const [username, setUsername] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [previewRows, setPreviewRows] = useState<ExcelPreviewRow[]>([]);

  async function loadUsers() {
    const res = await fetch("/api/admin/users");
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users || []);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mobile, username, firstName, lastName, adminApproved: true }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "خطا در ثبت کاربر");
      return;
    }
    setMobile("");
    setUsername("");
    setFirstName("");
    setLastName("");
    setMsg("کاربر ثبت شد.");
    await loadUsers();
  }

  async function toggleField(u: AdminUser, field: "active" | "adminApproved") {
    await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, [field]: !u[field] }),
    });
    await loadUsers();
  }

  async function handleExcelUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr("");
    setMsg("");
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/admin/users/import/preview", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "خطا در خواندن فایل اکسل");
      return;
    }
    setPreviewRows(data.rows || []);
  }

  async function handleCommitExcel() {
    const res = await fetch("/api/admin/users/import/commit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows: previewRows }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "خطا در ورود اکسل");
      return;
    }
    setMsg(`اکسل وارد شد: ${data.created} جدید، ${data.updated} به‌روزرسانی، ${data.granted} مجوز.`);
    setPreviewRows([]);
    await loadUsers();
  }

  return (
    <div className="space-y-6">
      {err && <div className="rounded-lg border border-red-400/50 bg-red-500/10 px-4 py-2 text-sm text-red-500">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-400/50 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-500">{msg}</div>}

      <form onSubmit={handleCreate} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <div>
          <label className="block text-xs mb-1">موبایل</label>
          <input dir="ltr" required value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="09123456789" className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs mb-1">نام کاربری</label>
          <input dir="ltr" required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="ali_reza" className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs mb-1">نام</label>
          <input value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs mb-1">نام خانوادگی</label>
          <input value={lastName} onChange={(e) => setLastName(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm" />
        </div>
        <button type="submit" className="rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-2 text-sm font-medium">
          ثبت کاربر
        </button>
      </form>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm">ورود گروهی با اکسل (mobile, username, first_name, last_name, content_slug)</h3>
          <input type="file" accept=".xlsx" onChange={handleExcelUpload} className="text-xs" />
        </div>
        {previewRows.length > 0 && (
          <div className="space-y-3">
            <div className="flex justify-end">
              <button type="button" onClick={handleCommitExcel} className="rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-1.5 text-xs">
                تأیید و ورود ردیف‌های سالم
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                    <th className="py-2 px-2 text-start">ردیف</th>
                    <th className="py-2 px-2 text-start">موبایل</th>
                    <th className="py-2 px-2 text-start">نام</th>
                    <th className="py-2 px-2 text-start">وضعیت</th>
                    <th className="py-2 px-2 text-start">خطاها</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((r) => (
                    <tr key={r.rowNumber} className="border-b border-[var(--border)] last:border-0">
                      <td className="py-1.5 px-2">{r.rowNumber}</td>
                      <td className="py-1.5 px-2" dir="ltr">{r.mobileRaw}</td>
                      <td className="py-1.5 px-2">{r.firstName} {r.lastName}</td>
                      <td className="py-1.5 px-2">{r.status === "valid" ? "سالم" : "خطا"}</td>
                      <td className="py-1.5 px-2 text-red-500">{r.errors.join("، ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] text-[var(--muted)]">
              <th className="py-2 px-3 text-start">نام</th>
              <th className="py-2 px-3 text-start">موبایل</th>
              <th className="py-2 px-3 text-start">نقش</th>
              <th className="py-2 px-3 text-start">تأیید مدیر</th>
              <th className="py-2 px-3 text-start">وضعیت</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-[var(--border)] last:border-0">
                <td className="py-2 px-3">{u.firstName} {u.lastName} ({u.username})</td>
                <td className="py-2 px-3 text-xs" dir="ltr">{u.mobileE164}</td>
                <td className="py-2 px-3 text-xs">{u.role}</td>
                <td className="py-2 px-3">
                  <button type="button" onClick={() => toggleField(u, "adminApproved")} className="rounded border border-[var(--border)] px-2 py-0.5 text-xs">
                    {u.adminApproved ? "تأییدشده" : "تأییدنشده"}
                  </button>
                </td>
                <td className="py-2 px-3">
                  <button type="button" onClick={() => toggleField(u, "active")} className={`rounded px-2 py-0.5 text-xs ${u.active ? "bg-emerald-600/20 text-emerald-500" : "bg-red-600/20 text-red-500"}`}>
                    {u.active ? "فعال" : "معلق"}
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
