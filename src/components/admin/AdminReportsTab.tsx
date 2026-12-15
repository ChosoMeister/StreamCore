"use client";

import { useEffect, useState } from "react";
import { Download, ArrowRight } from "lucide-react";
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
  return <bdi dir="ltr">{[Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, "0")).join(":")}</bdi>;
}
function Coverage({ pct }: { pct: number }) {
  return <div className="min-w-24 space-y-1">
    <span>{number.format(pct)}٪</span>
    <div className="h-1.5 overflow-hidden rounded-full bg-[var(--progress-track)]">
      <div className="h-full bg-[var(--progress-fill)]" style={{ width: pct + "%" }} />
    </div>
  </div>;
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

  useEffect(() => {
    if (invalid) return;
    const controller = new AbortController();
    setError(false);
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
    return () => controller.abort();
  }, [key, invalid, attempt]);

  const dates = new Intl.DateTimeFormat("fa", { dateStyle: "short", timeStyle: "short", timeZone: data?.zone });
  const date = (d: Date | null) => d ? dates.format(new Date(d)) : "—";
  const rows = data?.rows ?? [];
  const count = (status: string) => number.format(rows.filter(r => r.status === status).length);
  const current = rows[0];
  const pageRows = person ? rows : rows.slice(page * pageSize, (page + 1) * pageSize);
  return (
    <div className="min-w-0 space-y-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">گزارش پیشرفت آموزش</h2>
        {ready && rows.length > 0 && <a href={`/api/admin/reports.xlsx?${key}`}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--primary)] px-4 py-3 text-[var(--primary-fg)]">
          <Download size={16} /> خروجی اکسل {person && "با ریز ویدیوها"}
        </a>}
      </div>
      <form className={card + " grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-3"}
        onSubmit={event => { event.preventDefault(); change("q", search.trim()); }}>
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
        <label className="flex min-h-11 items-center gap-2 sm:col-span-2">
          <input type="checkbox" checked={params.has("granted")} onChange={e => change("granted", e.target.checked ? "1" : "")} />
          فقط دسترسی‌های مستقیم
        </label>
        <Button variant="secondary" onClick={() => { setParams(new URLSearchParams()); setSearch(""); setPerson(""); setPage(0); }}>پاک کردن فیلترها</Button>
      </form>
      <p className="leading-7 text-[var(--muted)]">
        پیشرفت بر اساس زمان یکتای تماشای قسمت‌های منتشرشده در کل سابقه است. حد تکمیل ۹۰٪ است.
        بازهٔ زمانی بر شروع پخش، ورود و حضور در کل سامانه اعمال می‌شود ({data?.zone}).
        زمان‌ها به ترتیب ساعت، دقیقه و ثانیه هستند.
      </p>
      {person && <Button variant="secondary" onClick={() => setPerson("")}><ArrowRight size={16} /> بازگشت به فهرست</Button>}
      {invalid ? <StatusMessage tone="error">تاریخ پایان باید بعد از شروع یا همان روز باشد.</StatusMessage>
        : error ? <StatusMessage tone="error">دریافت گزارش ناموفق بود. <Button variant="secondary" onClick={() => setAttempt(a => a + 1)}>تلاش دوباره</Button></StatusMessage>
        : !ready ? <p role="status">در حال تهیهٔ گزارش…</p>
        : !rows.length ? <StatusMessage>برای این فیلترها کارمندی یافت نشد.</StatusMessage>
        : <>
          {!person && <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[["کارکنان", number.format(rows.length)], ["شروع نشده", count("waiting")], ["در حال یادگیری", count("started")], ["تکمیل شده", count("complete")]].map(([label, value]) =>
              <div className={card} key={label}><span className="text-[var(--muted)]">{label}</span><strong className="mt-2 block text-2xl">{value}</strong></div>)}
          </div>}
          <div className="flex gap-2">
            <Button aria-pressed={!presence} variant={presence ? "secondary" : "primary"} onClick={() => setPresence(false)}>پیشرفت و پخش</Button>
            <Button aria-pressed={presence} variant={presence ? "primary" : "secondary"} onClick={() => setPresence(true)}>ورود و حضور</Button>
          </div>
          <h3 className="font-bold">{person ? current.fullName : "برای مشاهدهٔ ریز ویدیوها نام کارمند را انتخاب کنید"}</h3>
          <div className="overflow-x-auto bg-[var(--card)]" tabIndex={0}>
            <table className="w-full text-start whitespace-nowrap" aria-label="پیشرفت کارکنان">
              <thead><tr>{(presence
                ? ["کارمند","تعداد ورود","آخرین ورود","حضور تقریبی (دقیقه)","روزهای حضور","آخرین حضور","موبایل"]
                : ["کارمند","پیشرفت کل","وضعیت","تکمیل از کل قسمت‌ها","تماشای یکتا","مدت محتوا","زمان پخش در بازه","آخرین تماشا","اولین تماشا","آثار دیده‌شده","قسمت‌های دیده‌شده","دفعات پخش","دسترسی مستقیم","موبایل"]).map(h => <th className="text-start" key={h}>{h}</th>)}</tr></thead>
              <tbody>{pageRows.map(r => <tr key={r.userId} className="border-t border-[var(--border)]">
                <td className="sticky start-0 max-w-40 whitespace-normal bg-[var(--card)]">
                  {person ? r.fullName : <button className="text-[var(--accent)] underline" onClick={() => setPerson(r.userId)}>{r.fullName}</button>}
                  <div className="text-xs text-[var(--muted)]">{r.username} {!r.enabled && "· تعلیق"}</div>
                </td>
                {!presence ? <>
                <td><Coverage pct={r.lifetimeCoveragePct} /></td><td>{labels[r.status]}</td>
                <td>{r.completed} از {r.total}</td><td>{time(r.covered)}</td><td>{time(r.duration)}</td>
                <td>{time(r.totalActiveMs)}</td><td>{date(r.lastWatchedAt)}</td><td>{date(r.first)}</td>
                <td>{r.coursesWatched}</td><td>{r.itemsWatched}</td><td>{r.playCount}</td>
                <td>{r.assigned}</td>
                </> : <>
                <td>{r.logins}</td><td>{date(r.lastLogin)}</td><td>{r.minutes || "—"}</td><td>{r.days}</td>
                <td>{date(r.lastSeen)}</td>
                </>}
                <td dir="ltr">{r.mobile}</td>
              </tr>)}</tbody>
            </table>
          </div>
          {!person && rows.length > pageSize && <div className="flex items-center justify-center gap-3">
            <Button variant="secondary" disabled={!page} onClick={() => setPage(page - 1)}>قبلی</Button>
            {page + 1} از {Math.ceil(rows.length / pageSize)}
            <Button variant="secondary" disabled={(page + 1) * pageSize >= rows.length} onClick={() => setPage(page + 1)}>بعدی</Button>
          </div>}
          {person && !presence && <div className="overflow-x-auto bg-[var(--card)]" tabIndex={0}>
            <table className="w-full whitespace-nowrap" aria-label="ریز ویدیوها">
              <thead><tr>{["اثر و قسمت","پیشرفت کل","وضعیت","زمان یکتا","مدت ویدیو","زمان پخش در بازه","دفعات پخش","آخرین تماشا","محل ادامه","دسترسی"].map(h => <th key={h} className="text-start">{h}</th>)}</tr></thead>
              <tbody>{current.details.map(e => <tr key={e.id} className="border-t border-[var(--border)]">
                <td className="whitespace-normal"><small>{[e.title,e.chapter].filter(Boolean).join(" / ")}</small><div>{e.label}</div></td>
                <td><Coverage pct={e.pct} /></td><td>{e.pct >= 90 ? labels.complete : e.unique ? labels.started : labels.waiting}</td>
                <td>{time(e.unique)}</td><td>{time(e.duration)}</td><td>{time(e.active)}</td><td>{e.count}</td>
                <td>{date(e.last)}</td><td>{time(e.position)}</td><td>{!e.available ? "فایل ناموجود" : !e.access ? "بسته" : e.granted ? "مستقیم" : "مجاز"}</td>
              </tr>)}</tbody>
            </table>
          </div>}
          <p className="text-xs leading-6 text-[var(--muted)]">حضور از زمان فعال‌سازی ثبت می‌شود. هر دقیقهٔ فعالیت در صفحهٔ قابل مشاهده یک بار شمرده می‌شود. پس از دو دقیقه بی‌تعامل، فقط پخش ویدیو حضور محسوب می‌شود. ورود و حضور به‌تنهایی یادگیری را اثبات نمی‌کنند.</p>
        </>}
    </div>
  );
}
