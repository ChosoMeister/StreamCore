"use client";

import { useEffect, useState } from "react";

interface OptionItem {
  id: string;
  label: string;
}

interface GrantRow {
  id: string;
  userId: string;
  titleId: string;
}

export function AdminGrantsTab() {
  const [titles, setTitles] = useState<OptionItem[]>([]);
  const [users, setUsers] = useState<OptionItem[]>([]);
  const [selectedTitleId, setSelectedTitleId] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [grants, setGrants] = useState<GrantRow[]>([]);

  useEffect(() => {
    Promise.all([fetch("/api/admin/titles"), fetch("/api/admin/users")]).then(async ([tRes, uRes]) => {
      if (tRes.ok) {
        const td = await tRes.json();
        const list = (td.titles || []).map((t: { id: string; title: string }) => ({ id: t.id, label: t.title }));
        setTitles(list);
        if (list[0]) setSelectedTitleId(list[0].id);
      }
      if (uRes.ok) {
        const ud = await uRes.json();
        const list = (ud.users || []).map((u: { id: string; username: string; mobileE164: string }) => ({
          id: u.id,
          label: `${u.username} (${u.mobileE164})`,
        }));
        setUsers(list);
        if (list[0]) setSelectedUserId(list[0].id);
      }
    });
  }, []);

  async function loadGrants(titleId: string) {
    if (!titleId) return;
    const res = await fetch(`/api/admin/grants?titleId=${titleId}`);
    if (res.ok) {
      const data = await res.json();
      setGrants(data.grants || []);
    }
  }

  useEffect(() => {
    loadGrants(selectedTitleId);
  }, [selectedTitleId]);

  async function handleGrant(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTitleId || !selectedUserId) return;
    await fetch("/api/admin/grants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titleId: selectedTitleId, userId: selectedUserId }),
    });
    await loadGrants(selectedTitleId);
  }

  async function handleRevoke(userId: string) {
    await fetch("/api/admin/grants", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titleId: selectedTitleId, userId }),
    });
    await loadGrants(selectedTitleId);
  }

  const userMap = new Map(users.map((u) => [u.id, u.label]));

  return (
    <div className="space-y-4">
      <form onSubmit={handleGrant} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
        <div>
          <label className="block text-xs mb-1">دوره / ویدیو</label>
          <select value={selectedTitleId} onChange={(e) => setSelectedTitleId(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm">
            {titles.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs mb-1">کاربر</label>
          <select value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm">
            {users.map((u) => (
              <option key={u.id} value={u.id}>{u.label}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-2 text-sm font-medium">
          اعطای دسترسی
        </button>
      </form>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
        <h3 className="font-bold text-sm mb-3">کاربران دارای مجوز صریح ({grants.length})</h3>
        <div className="space-y-2">
          {grants.map((g) => (
            <div key={g.id} className="flex items-center justify-between border-b border-[var(--border)] pb-2 last:border-0 text-sm">
              <span>{userMap.get(g.userId) ?? g.userId}</span>
              <button type="button" onClick={() => handleRevoke(g.userId)} className="text-xs text-red-500 hover:underline">
                لغو دسترسی
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
