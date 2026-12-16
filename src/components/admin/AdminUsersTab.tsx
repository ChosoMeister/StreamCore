"use client";

import { useEffect, useState } from "react";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { TextField } from "@/components/ui/Field";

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
  const [role, setRole] = useState<"user" | "admin">("user");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [previewRows, setPreviewRows] = useState<ExcelPreviewRow[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ firstName: "", lastName: "", username: "", mobile: "" });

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
      body: JSON.stringify({ mobile, username, firstName, lastName, role, adminApproved: true }),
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
    setRole("user");
    setMsg("کاربر ثبت شد.");
    await loadUsers();
  }

  async function toggleRole(u: AdminUser) {
    setErr("");
    const nextRole = u.role === "admin" ? "user" : "admin";
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, role: nextRole }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setErr(data?.error || "خطا در تغییر نقش کاربر");
      return;
    }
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

  function startEdit(u: AdminUser) {
    setErr("");
    setMsg("");
    setEditingId(u.id);
    setEditForm({
      firstName: u.firstName,
      lastName: u.lastName,
      username: u.username,
      mobile: u.mobileE164,
    });
  }

  async function saveEdit(id: string) {
    setErr("");
    setMsg("");
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...editForm }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setErr(data?.error || "خطا در ویرایش کاربر");
      return;
    }
    setEditingId(null);
    setMsg("مشخصات کاربر به‌روزرسانی شد.");
    await loadUsers();
  }

  async function deleteUser(u: AdminUser) {
    if (!window.confirm(`حذف کاربر ${u.firstName} ${u.lastName} (${u.username})؟`)) return;
    setErr("");
    setMsg("");
    const res = await fetch("/api/admin/users", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setErr(data?.error || "خطا در حذف کاربر");
      return;
    }
    setMsg("کاربر حذف شد.");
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
      {err && <StatusMessage tone="error">{err}</StatusMessage>}
      {msg && <StatusMessage tone="success">{msg}</StatusMessage>}

      <form onSubmit={handleCreate} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
        <TextField label="موبایل" dir="ltr" required value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="09123456789" />
        <TextField label="نام کاربری" dir="ltr" required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="ali_reza" />
        <TextField label="نام" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        <TextField label="نام خانوادگی" value={lastName} onChange={(e) => setLastName(e.target.value)} />
        <label className="flex flex-col gap-1 text-xs">
          <span>نقش</span>
          <select value={role} onChange={(e) => setRole(e.target.value as "user" | "admin")} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-2 text-sm">
            <option value="user">کاربر</option>
            <option value="admin">ادمین</option>
          </select>
        </label>
        <button type="submit" className="rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] px-4 py-2 text-sm font-medium">
          ثبت کاربر
        </button>
      </form>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm">ورود گروهی با اکسل (mobile, username, first_name, last_name, content_slug)</h3>
          <TextField type="file" label="فایل اکسل" accept=".xlsx" onChange={handleExcelUpload} />
        </div>
        {previewRows.length > 0 && (
          <div className="space-y-3">
            <div className="flex justify-end">
              <button type="button" onClick={handleCommitExcel} className="rounded-lg bg-[var(--primary)] text-[var(--primary-fg)] px-4 py-1.5 text-xs">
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
              <th className="py-2 px-3 text-start">عملیات</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-[var(--border)] last:border-0">
                <td className="py-2 px-3">
                  {editingId === u.id ? (
                    <div className="flex flex-wrap gap-1.5">
                      <input value={editForm.firstName} onChange={(e) => setEditForm((f) => ({ ...f, firstName: e.target.value }))} placeholder="نام" className="w-24 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs" />
                      <input value={editForm.lastName} onChange={(e) => setEditForm((f) => ({ ...f, lastName: e.target.value }))} placeholder="نام خانوادگی" className="w-24 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs" />
                      <input dir="ltr" value={editForm.username} onChange={(e) => setEditForm((f) => ({ ...f, username: e.target.value }))} placeholder="username" className="w-28 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs" />
                    </div>
                  ) : (
                    <>{u.firstName} {u.lastName} ({u.username})</>
                  )}
                </td>
                <td className="py-2 px-3 text-xs" dir="ltr">
                  {editingId === u.id ? (
                    <input dir="ltr" value={editForm.mobile} onChange={(e) => setEditForm((f) => ({ ...f, mobile: e.target.value }))} className="w-32 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs" />
                  ) : (
                    u.mobileE164
                  )}
                </td>
                <td className="py-2 px-3 text-xs">
                  <button
                    type="button"
                    onClick={() => toggleRole(u)}
                    className={`rounded px-2 py-0.5 text-xs ${u.role === "admin" ? "bg-purple-600/20 text-purple-400" : "border border-[var(--border)]"}`}
                  >
                    {u.role === "admin" ? "ادمین" : "کاربر"}
                  </button>
                </td>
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
                <td className="py-2 px-3">
                  {editingId === u.id ? (
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => saveEdit(u.id)} className="rounded bg-[var(--primary)] text-[var(--primary-fg)] px-2 py-0.5 text-xs">ذخیره</button>
                      <button type="button" onClick={() => setEditingId(null)} className="rounded border border-[var(--border)] px-2 py-0.5 text-xs">انصراف</button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => startEdit(u)} className="rounded border border-[var(--border)] px-2 py-0.5 text-xs">ویرایش</button>
                      <button type="button" onClick={() => deleteUser(u)} className="rounded bg-red-600/20 text-red-500 px-2 py-0.5 text-xs">حذف</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
