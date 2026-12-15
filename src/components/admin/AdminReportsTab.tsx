"use client";

import { useEffect, useState } from "react";
import { Download, ArrowRight, Users, CheckCircle2, PlayCircle, Clock, TrendingUp } from "lucide-react";
import { Field, TextField } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { StatusMessage } from "@/components/ui/StatusMessage";
import type { LearningReport } from "@/modules/reports/learning";

const labels = { waiting: "شروع نشده", started: "در حال یادگیری", complete: "تکمیل شده", empty: "بدون محتوا" };
const pageSize = 25;
const card = "rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4";
const number = new Intl.NumberFormat("fa");

function time(ms: number) {
  const s = Math.round(ms / 1000);
  return <bdi dir="ltr" className="tabular-nums">{[Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, "0")).join(":")}</bdi>;
}

function Coverage({ pct }: { pct: number }) {
  return (
    <div className="min-w-24 space-y-1.5">
      <span className="text-xs font-medium tabular-nums">{number.format(pct)}٪</span>
      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--progress-track)]">
        <div className="h-full bg-[var(--progress-fill)] transition-[width]" style={{ width: pct + "%" }} />
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: keyof typeof labels }) {
  const styles: Record<string, string> = {
    complete: "bg-[var(--success-bg)] text-[var(--success-fg)] border-[var(--success-border)]",
    started: "bg-[var(--primary)]/10 text-[var(--accent)] border-[var(--accent)]/30",
    waiting: "bg-[var(--bg)] text-[var(--muted)] border-[var(--border)]",
    empty: "bg-[var(--bg)] text-[var(--muted)] border-[var(--border)]",
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status] ?? styles.waiting}`}>
      {labels[status]}
    </span>
  );
}

export function AdminReportsTab() {
  const [params, setParams] = useState(new URLSearchParams());
  const [data, setData] = useState<LearningReport>();
  const [error, setError] = useState(false);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [presence, setPresence] = useState(false);
  const [person, setPerson] = useState("");
  const [attempt, setAttempt] = useState(0);
  const query = new URLSearchParams(params);
  if (person) query.set("userId", person);
  const key = query.toString();
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const invalid = Boolean(from && to && from > to);
  const [loaded, setLoaded] = useState<string>();
  const ready = !invalid && !error && loaded === key && data;

  function change(name: string, value: string) {
    const next = new URLSearchParams(params);
    if (name === "titleId") next.delete("itemId");
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next);
    setPage(0);
    setPerson("");
  }

  function applyQuickRange(days: number | null) {
    const next = new URLSearchParams(params);
    if (days === null) {
      next.delete("from");
      next.delete("to");
    } else {
      const end = new Date();
      const start = new Date(end.getTime() - days * 86400000);
      next.set("from", start.toISOString().slice(0, 10));
      next.set("to", end.toISOString().slice(0, 10));
    }
    setParams(next);
    setPage(0);
    setPerson("");
  }

  useEffect(() => {
    if (invalid) return;
    const controller = new AbortController();
    setError(false);
    const timer = window.setTimeout(() => {
      fetch("/api/admin/reports?" + key, { signal: controller.signal })
        .then(async res => {
          if (!res.ok) throw new Error();
          const report = await res.json();
          if (!controller.signal.aborted) {
            setData(report);
            setLoaded(key);
          }
        })
        .catch(() => { if (!controller.signal.aborted) setError(true); });
    }, key && !person ? 250 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, invalid, attempt, person]);

  const dates = new Intl.DateTimeFormat("fa", { dateStyle: "short", timeStyle: "short", timeZone: data?.zone });
  const date = (d: Date | null) => d ? dates.format(new Date(d)) : "—";
  const rows = data?.rows ?? [];
  const countNum = (status: string) => rows.filter(r => r.status === status).length;
  const avgPct = rows.length > 0
    ? Math.round((rows.reduce((s, r) => s + r.lifetimeCoveragePct, 0) / rows.length) * 10) / 10
    : 0;
  const totalActiveMs = rows.reduce((s, r) => s + r.totalActiveMs, 0);
  const current = rows[0];
  const pageRows = person ? rows : rows.slice(page * pageSize, (page + 1) * pageSize);

  return (
    <div className="min-w-0 space-y-5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">داشبورد گزارش و پیشرفت آموزش</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5">پایش پیشرفت، تکمیل دوره‌ها، حضور و خروجی کامل اکسل</p>
        </div>
        {ready && rows.length > 0 && (
          <a
            href={`/api/admin/reports.xlsx?${key}`}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-xs font-medium text-[var(--primary-fg)] shadow-sm hover:opacity-95 transition"
          >
            <Download size={16} /> خروجی اکسل کامل {person && "(با ریز ویدیوها)"}
          </a>
        )}
      </div>

      <form
        className={card + " space-y-4"}
        onSubmit={event => { event.preventDefault(); change("q", search.trim()); }}
      >
        <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Field label="دوره یا ویدیوی مستقل">{control => (
            <select {...control} value={params.get("titleId") ?? ""} onChange={e => change("titleId", e.target.value)}>
              <option value="">همهٔ آثار</option>
              {data?.titles.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          )}</Field>
          <Field label="قسمت">{control => (
            <select {...control} disabled={!params.has("titleId") || !ready} value={params.get("itemId") ?? ""}
              onChange={e => change("itemId", e.target.value)}>
              <option value="">همهٔ قسمت‌ها</option>
              {data?.episodes.map(e => <option key={e.id} value={e.id}>{[e.chapter, e.label].filter(Boolean).join(" / ")}</option>)}
            </select>
          )}</Field>
          <Field label="وضعیت">{control => (
            <select {...control} value={params.get("status") ?? ""} onChange={e => change("status", e.target.value)}>
              <option value="">همه</option>
              {Object.entries(labels).filter(([id]) => id !== "empty").map(([id, text]) => <option key={id} value={id}>{text}</option>)}
              <option value="inactive">بدون پخش در بازه</option>
            </select>
          )}</Field>
          <TextField label="از تاریخ میلادی" type="date" value={from} onChange={e => change("from", e.target.value)} />
          <TextField label="تا پایان روز میلادی" type="date" value={to} onChange={e => change("to", e.target.value)} />
          <div className="flex min-w-0 items-end gap-2">
            <TextField label="نام، نام کاربری یا موبایل" maxLength={100} value={search} onChange={e => setSearch(e.target.value)} />
            <Button type="submit" variant="secondary">جست‌وجو</Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[var(--muted)]">بازه سریع:</span>
            <button type="button" onClick={() => applyQuickRange(7)} className="rounded-lg border border-[var(--border)] px-2.5 py-1 hover:bg-[var(--bg)]">۷ روز اخیر</button>
            <button type="button" onClick={() => applyQuickRange(30)} className="rounded-lg border border-[var(--border)] px-2.5 py-1 hover:bg-[var(--bg)]">۳۰ روز اخیر</button>
            <button type="button" onClick={() => applyQuickRange(null)} className="rounded-lg border border-[var(--border)] px-2.5 py-1 hover:bg-[var(--bg)]">همه زمان‌ها</button>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={params.has("granted")} onChange={e => change("granted", e.target.checked ? "1" : "")} />
              فقط دسترسی‌های مستقیم
            </label>
            <Button variant="secondary" onClick={() => { setParams(new URLSearchParams()); setSearch(""); setPerson(""); setPage(0); }}>
              پاک کردن فیلترها
            </Button>
          </div>
        </div>
      </form>

      {person && <Button variant="secondary" onClick={() => setPerson("")}><ArrowRight size={16} /> بازگشت به فهرست</Button>}
      {invalid ? <StatusMessage tone="error">تاریخ پایان باید بعد از شروع یا همان روز باشد.</StatusMessage>
        : error ? <StatusMessage tone="error">دریافت گزارش ناموفق بود. <Button variant="secondary" onClick={() => setAttempt(a => a + 1)}>تلاش دوباره</Button></StatusMessage>
        : !ready ? <p role="status">در حال تهیهٔ گزارش…</p>
        : !rows.length ? <StatusMessage>برای این فیلترها کارمندی یافت نشد.</StatusMessage>
        : <>
          {!person && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className={card}>
                <div className="flex items-center justify-between text-xs text-[var(--muted)]"><span>کارکنان</span><Users size={15} /></div>
                <strong className="mt-2 block text-2xl tabular-nums">{number.format(rows.length)}</strong>
              </div>
              <div className={card}>
                <div className="flex items-center justify-between text-xs text-[var(--muted)]"><span>تکمیل شده</span><CheckCircle2 size={15} className="text-[var(--success-fg)]" /></div>
                <strong className="mt-2 block text-2xl tabular-nums">{number.format(countNum("complete"))}</strong>
              </div>
              <div className={card}>
                <div className="flex items-center justify-between text-xs text-[var(--muted)]"><span>در حال یادگیری</span><PlayCircle size={15} className="text-[var(--accent)]" /></div>
                <strong className="mt-2 block text-2xl tabular-nums">{number.format(countNum("started"))}</strong>
              </div>
              <div className={card}>
                <div className="flex items-center justify-between text-xs text-[var(--muted)]"><span>شروع نشده</span><Clock size={15} /></div>
                <strong className="mt-2 block text-2xl tabular-nums">{number.format(countNum("waiting"))}</strong>
              </div>
              <div className={card}>
                <div className="flex items-center justify-between text-xs text-[var(--muted)]"><span>میانگین پیشرفت</span><TrendingUp size={15} /></div>
                <strong className="mt-2 block text-2xl tabular-nums">{number.format(avgPct)}٪</strong>
              </div>
              <div className={card}>
                <div className="flex items-center justify-between text-xs text-[var(--muted)]"><span>مجموع پخش</span><Clock size={15} /></div>
                <strong className="mt-2 block text-xl tabular-nums">{time(totalActiveMs)}</strong>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--card)] p-1">
              <button
                type="button"
                aria-pressed={!presence}
                onClick={() => setPresence(false)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${!presence ? "bg-[var(--primary)] text-[var(--primary-fg)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
              >
                پیشرفت و پخش
              </button>
              <button
                type="button"
                aria-pressed={presence}
                onClick={() => setPresence(true)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${presence ? "bg-[var(--primary)] text-[var(--primary-fg)]" : "text-[var(--muted)] hover:text-[var(--fg)]"}`}
              >
                ورود و حضور
              </button>
            </div>
            <span className="text-xs text-[var(--muted)]">
              {person ? current.fullName : "برای مشاهدهٔ ریز ویدیوها روی نام کارمند کلیک کنید"}
            </span>
          </div>

          <div className="overflow-x-auto bg-[var(--card)]" tabIndex={0}>
            <table className="w-full text-start whitespace-nowrap" aria-label="پیشرفت کارکنان">
              <thead><tr>{(presence
                ? ["کارمند","تعداد ورود","آخرین ورود","حضور تقریبی (دقیقه)","روزهای حضور","آخرین حضور","موبایل"]
                : ["کارمند","پیشرفت کل","وضعیت","تکمیل از کل قسمت‌ها","تماشای یکتا","مدت محتوا","زمان پخش در بازه","آخرین تماشا","اولین تماشا","آثار دیده‌شده","قسمت‌های دیده‌شده","دفعات پخش","دسترسی مستقیم","موبایل"]).map(h => <th className="text-start" key={h}>{h}</th>)}</tr></thead>
              <tbody>{pageRows.map(r => <tr key={r.userId} className="border-t border-[var(--border)]">
                <td className="sticky start-0 max-w-44 whitespace-normal bg-[var(--card)]">
                  {person ? r.fullName : <button className="font-medium text-[var(--accent)] hover:underline text-start" onClick={() => setPerson(r.userId)}>{r.fullName}</button>}
                  <div className="text-xs text-[var(--muted)]">{r.username} {!r.enabled && "· تعلیق"}</div>
                </td>
                {!presence ? <>
                <td><Coverage pct={r.lifetimeCoveragePct} /></td>
                <td><StatusBadge status={r.status} /></td>
                <td className="tabular-nums">{r.completed} از {r.total}</td><td>{time(r.covered)}</td><td>{time(r.duration)}</td>
                <td>{time(r.totalActiveMs)}</td><td>{date(r.lastWatchedAt)}</td><td>{date(r.first)}</td>
                <td className="tabular-nums">{r.coursesWatched}</td><td className="tabular-nums">{r.itemsWatched}</td><td className="tabular-nums">{r.playCount}</td>
                <td>{r.assigned}</td>
                </> : <>
                <td className="tabular-nums">{r.logins}</td><td>{date(r.lastLogin)}</td><td className="tabular-nums">{r.minutes || "—"}</td><td className="tabular-nums">{r.days}</td>
                <td>{date(r.lastSeen)}</td>
                </>}
                <td dir="ltr" className="tabular-nums">{r.mobile}</td>
              </tr>)}</tbody>
            </table>
          </div>
          {!person && rows.length > pageSize && <div className="flex items-center justify-center gap-3">
            <Button variant="secondary" disabled={!page} onClick={() => setPage(page - 1)}>قبلی</Button>
            <span className="tabular-nums">{page + 1} از {Math.ceil(rows.length / pageSize)}</span>
            <Button variant="secondary" disabled={(page + 1) * pageSize >= rows.length} onClick={() => setPage(page + 1)}>بعدی</Button>
          </div>}
          {person && !presence && <div className="overflow-x-auto bg-[var(--card)]" tabIndex={0}>
            <table className="w-full whitespace-nowrap" aria-label="ریز ویدیوها">
              <thead><tr>{["اثر و قسمت","پیشرفت کل","وضعیت","زمان یکتا","مدت ویدیو","زمان پخش در بازه","دفعات پخش","آخرین تماشا","محل ادامه","دسترسی"].map(h => <th key={h} className="text-start">{h}</th>)}</tr></thead>
              <tbody>{current.details.map(e => <tr key={e.id} className="border-t border-[var(--border)]">
                <td className="whitespace-normal"><small>{[e.title,e.chapter].filter(Boolean).join(" / ")}</small><div>{e.label}</div></td>
                <td><Coverage pct={e.pct} /></td>
                <td><StatusBadge status={e.pct >= 90 ? "complete" : e.unique ? "started" : "waiting"} /></td>
                <td>{time(e.unique)}</td><td>{time(e.duration)}</td><td>{time(e.active)}</td><td className="tabular-nums">{e.count}</td>
                <td>{date(e.last)}</td><td>{time(e.position)}</td><td>{!e.available ? "فایل ناموجود" : !e.access ? "بسته" : e.granted ? "مستقیم" : "مجاز"}</td>
              </tr>)}</tbody>
            </table>
          </div>}
          <p className="text-xs leading-6 text-[var(--muted)]">
            پیشرفت بر اساس زمان یکتای تماشای قسمت‌های منتشرشده در کل سابقه (حد تکمیل ۹۰٪) و منطقه زمانی {data?.zone} محاسبه می‌شود. ورود و حضور به‌تنهایی یادگیری را اثبات نمی‌کنند.
          </p>
        </>}
    </div>
  );
}
