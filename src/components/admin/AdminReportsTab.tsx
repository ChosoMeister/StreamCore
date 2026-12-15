"use client";

import { useEffect, useState } from "react";

interface ReportRow {
  userId: string;
  mobile: string;
  fullName: string;
  coursesWatched: number;
  itemsWatched: number;
  totalActiveMs: number;
  lifetimeCoveragePct: number;
  lastWatchedAt: string | null;
  playCount: number;
}

export function AdminReportsTab() {
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  async function load() {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const res = await fetch(`/api/admin/reports?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setRows(data.rows || []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const xlsxParams = new URLSearchParams();
  if (from) xlsxParams.set("from", from);
  if (to) xlsxParams.set("to", to);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 flex flex-wrap gap-3 items-end justify-between">
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="block text-xs mb-1">از تاریخ</label>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm" />
          </div>
          <div>
            <label className="block text-xs mb-1">تا تاریخ</label>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm" />
          </div>
          <button type="button" onClick={load} className="rounded-lg border border-[var(--border)] px-4 py-1.5 text-sm">
            اعمال فیلتر
          </button>
        </div>
        <a
          href={`/api/admin/reports.xlsx?${xlsxParams.toString()}`}
          className="rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-2 text-sm font-medium"
        >
          دانلود خروجی XLSX
        </a>
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] text-[var(--muted)]">
              <th className="py-2 px-3 text-start">موبایل</th>
              <th className="py-2 px-3 text-start">نام</th>
              <th className="py-2 px-3 text-start">دوره‌ها</th>
              <th className="py-2 px-3 text-start">قسمت‌ها</th>
              <th className="py-2 px-3 text-start">زمان فعال (دقیقه)</th>
              <th className="py-2 px-3 text-start">پوشش کل</th>
              <th className="py-2 px-3 text-start">دفعات پخش</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.userId} className="border-b border-[var(--border)] last:border-0">
                <td className="py-2 px-3 text-xs" dir="ltr">{r.mobile}</td>
                <td className="py-2 px-3">{r.fullName}</td>
                <td className="py-2 px-3">{r.coursesWatched}</td>
                <td className="py-2 px-3">{r.itemsWatched}</td>
                <td className="py-2 px-3">{Math.round((r.totalActiveMs / 60000) * 10) / 10}</td>
                <td className="py-2 px-3">{r.lifetimeCoveragePct}%</td>
                <td className="py-2 px-3">{r.playCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
