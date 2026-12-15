"use client";

import { useEffect, useState } from "react";

export function AdminSettingsTab() {
  const [brandName, setBrandName] = useState("StreamCore");
  const [accentColor, setAccentColor] = useState("#881337");
  const [localeDefault, setLocaleDefault] = useState<"fa" | "en">("fa");
  const [health, setHealth] = useState<{ smsProvider: string; smsConfigured: boolean; storageHealthy: boolean } | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetch("/api/admin/settings").then(async (res) => {
      if (res.ok) {
        const data = await res.json();
        if (data.settings) {
          setBrandName(data.settings.brandName || "StreamCore");
          setAccentColor(data.settings.accentColor || "#881337");
          setLocaleDefault(data.settings.localeDefault || "fa");
        }
        setHealth(data.health || null);
      }
    });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brandName, accentColor, localeDefault }),
    });
    if (res.ok) setMsg("تنظیمات ذخیره شد.");
  }

  return (
    <div className="space-y-4">
      {msg && <div className="rounded-lg border border-emerald-400/50 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-500">{msg}</div>}
      <form onSubmit={handleSave} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <div>
          <label className="block text-xs mb-1">نام برند</label>
          <input value={brandName} onChange={(e) => setBrandName(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs mb-1">رنگ اصلی</label>
          <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-1" />
        </div>
        <div>
          <label className="block text-xs mb-1">زبان پیش‌فرض</label>
          <select value={localeDefault} onChange={(e) => setLocaleDefault(e.target.value as "fa" | "en")} className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm">
            <option value="fa">فارسی (RTL)</option>
            <option value="en">English (LTR)</option>
          </select>
        </div>
        <button type="submit" className="rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-2 text-sm font-medium">
          ذخیره تنظیمات
        </button>
      </form>

      {health && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-sm space-y-1">
          <div>وضعیت پیامک ({health.smsProvider}): {health.smsConfigured ? "متصل / آماده" : "پیکربندی نشده"}</div>
          <div>وضعیت استوریج رسانه: {health.storageHealthy ? "سالم و قابل خواندن" : "خطا در دسترسی"}</div>
        </div>
      )}
    </div>
  );
}
