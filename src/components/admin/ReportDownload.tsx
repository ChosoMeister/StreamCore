"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/Button";

export function ReportDownload({ query, person }: { query: string; person: boolean }) {
  const [job, setJob] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const url = "/api/admin/reports.xlsx?job=" + job;
  async function start() {
    setMessage("");
    setBusy(true);
    try {
      const response = await fetch("/api/admin/reports.xlsx?" + query, { method: "POST" });
      if (!response.ok) throw new Error(String(response.status));
      setJob((await response.json()).id);
    } catch (error) {
      setBusy(false);
      setMessage(error instanceof Error && error.message === "409" ?
        "یک خروجی در حال تهیه است. کمی بعد دوباره امتحان کنید." : "ثبت درخواست ناموفق بود.");
    }
  }

  useEffect(() => {
    if (!job) return;
    const controller = new AbortController();
    let timer: number;
    let tries = 0;
    async function poll() {
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error();
        const { status } = await res.json();
        if (controller.signal.aborted) return;
        if (status === "ready") {
          setReady(true);
          setBusy(false);
        } else if (status === "failed" || ++tries >= 150) throw new Error();
        else timer = window.setTimeout(poll, 2000);
      } catch {
        if (!controller.signal.aborted) {
          setMessage("خروجی آماده نشد. وضعیت سرویس گزارش را بررسی کنید.");
          setBusy(false);
          setJob("");
        }
      }
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [job, url]);

  return <div role="status" className="text-sm">
    {ready ? <a href={url + "&download=1"} className="text-[var(--accent)] underline">دانلود اکسل (اعتبار ۳۰ دقیقه از ثبت درخواست)</a> :
      <Button disabled={busy} onClick={start}>
        <Download size={16} /> {busy ? "در حال تهیهٔ فایل…" : person ? "خروجی اکسل با ریز ویدیوها" : "خروجی اکسل کامل"}
      </Button>}
    {message && <p>{message}</p>}
  </div>;
}
