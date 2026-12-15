"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Field, TextField } from "@/components/ui/Field";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { brandStyles, contrastRatio, DEFAULT_BRAND_COLOR } from "@/lib/appearance";

export function AdminSettingsTab() {
  const router = useRouter();
  const [brandName, setBrandName] = useState("StreamCore");
  const [accentColor, setAccentColor] = useState(DEFAULT_BRAND_COLOR);
  const [localeDefault, setLocaleDefault] = useState<"fa" | "en">("fa");
  const [health, setHealth] = useState<{ smsProvider: string; smsConfigured: boolean; storageHealthy: boolean } | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: "error" | "success" } | null>(null);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/settings", { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Settings request failed");
        const data = await res.json();
        if (controller.signal.aborted) return;
        setBrandName(data.settings.brandName);
        setAccentColor(data.settings.accentColor);
        setLocaleDefault(data.settings.localeDefault);
        setHealth(data.health);
        setReady(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setMessage({ tone: "error", text: "بارگذاری تنظیمات انجام نشد. صفحه را دوباره بارگذاری کنید." });
        }
      });
    return () => controller.abort();
  }, []);

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (!ready || saving) return;
    setMessage(null);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandName, accentColor, localeDefault }),
      });
      if (!res.ok) throw new Error("Settings update failed");
      setMessage({ tone: "success", text: "تنظیمات ذخیره شد." });
      router.refresh();
    } catch {
      setMessage({ tone: "error", text: "ذخیرهٔ تنظیمات انجام نشد. دوباره تلاش کنید." });
    } finally {
      setSaving(false);
    }
  }

  const previewStyles = brandStyles(accentColor);
  const buttonContrast = Math.max(contrastRatio(accentColor, "#ffffff"), contrastRatio(accentColor, "#000000"));
  const displayRatio = new Intl.NumberFormat("fa", { maximumFractionDigits: 2 }).format(buttonContrast);

  return (
    <div className="space-y-4">
      {message && <StatusMessage tone={message.tone}>{message.text}</StatusMessage>}
      <form onSubmit={handleSave} className="grid grid-cols-1 items-end gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 md:grid-cols-4">
        <TextField
          label="نام برند"
          required
          maxLength={80}
          value={brandName}
          onChange={(e) => setBrandName(e.target.value)}
        />
        <TextField label="رنگ اصلی" type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} />
        <Field label="زبان پیش‌فرض">
          {(control) => (
            <select {...control} className={`${control.className} h-11 bg-[var(--bg)]`} value={localeDefault} onChange={(e) => setLocaleDefault(e.target.value === "en" ? "en" : "fa")}>
              <option value="fa">فارسی (RTL)</option>
              <option value="en">English (LTR)</option>
            </select>
          )}
        </Field>
        <Button type="submit" disabled={!ready || saving || !brandName.trim()}>
          {saving ? "در حال ذخیره…" : "ذخیره تنظیمات"}
        </Button>
      </form>

      <section aria-labelledby="brand-preview-heading" className="space-y-3">
        <h3 id="brand-preview-heading" className="text-sm font-bold">پیش‌نمایش رنگ برند</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {([{ theme: "light", label: "روشن" }, { theme: "dark", label: "تاریک" }] as const).map(({ theme, label }) => (
            <div key={theme} style={previewStyles} className={`${theme} space-y-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 text-sm text-[var(--fg)]`}>
              <p>{label}</p>
              <p dir="auto" className="break-words font-bold text-[var(--accent)]">{brandName || "StreamCore"}</p>
              <span className="inline-flex rounded-lg bg-[var(--primary)] px-4 py-2 font-medium text-[var(--primary-fg)]">دکمهٔ اصلی</span>
              <p className="text-[var(--muted)]">کنتراست متن دکمه {displayRatio} به ۱</p>
            </div>
          ))}
        </div>
      </section>

      {health && (
        <div className="space-y-1 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-sm">
          <div>وضعیت پیامک ({health.smsProvider}): {health.smsConfigured ? "متصل / آماده" : "پیکربندی نشده"}</div>
          <div>وضعیت استوریج رسانه: {health.storageHealthy ? "سالم و قابل خواندن" : "خطا در دسترسی"}</div>
        </div>
      )}
    </div>
  );
}
