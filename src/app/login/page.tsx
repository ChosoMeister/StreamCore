"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo") || "/";

  const [step, setStep] = useState<"mobile" | "otp" | "profile">("mobile");
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [username, setUsername] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "خطا در ارسال کد");
        return;
      }
      setStep("otp");
      setCooldown(60);
    } catch {
      setError("خطای ارتباط با سرور");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile, code, returnTo }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "کد نامعتبر است");
        return;
      }
      if (data.isNewUser) {
        setUsername(data.user?.username || "");
        setFirstName(data.user?.firstName || "");
        setLastName(data.user?.lastName || "");
        setStep("profile");
      } else {
        router.push(data.returnTo || "/");
        router.refresh();
      }
    } catch {
      setError("خطای ارتباط با سرور");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, firstName, lastName }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "خطا در ذخیره مشخصات");
        return;
      }
      router.push(returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/");
      router.refresh();
    } catch {
      setError("خطای ارتباط با سرور");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg)]">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-xl">
            S
          </div>
          <h1 className="text-xl font-bold">
            {step === "profile" ? "تکمیل مشخصات" : "ورود به سامانه"}
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {step === "mobile" && "شماره موبایل خود را وارد کنید"}
            {step === "otp" && "کد ۶ رقمی ارسال‌شده را وارد کنید"}
            {step === "profile" && "این فرم تنها یک‌بار نمایش داده می‌شود"}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 dark:border-red-800 px-3 py-2 text-sm text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {step === "mobile" && (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div>
              <label htmlFor="mobile" className="block text-sm font-medium mb-1">
                شماره موبایل
              </label>
              <input
                id="mobile"
                type="tel"
                dir="ltr"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="09123456789"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50"
            >
              {loading ? "در حال ارسال..." : "ارسال کد تأیید"}
            </button>
          </form>
        )}

        {step === "otp" && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label htmlFor="code" className="block text-sm font-medium mb-1">
                کد تأیید ۶ رقمی
              </label>
              <input
                id="code"
                type="text"
                inputMode="numeric"
                dir="ltr"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-center text-lg tracking-widest"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50"
            >
              {loading ? "در حال بررسی..." : "تأیید و ورود"}
            </button>
            <button
              type="button"
              disabled={cooldown > 0 || loading}
              onClick={handleRequestOtp}
              className="w-full rounded-lg border border-[var(--border)] px-4 py-2 text-sm hover:bg-[var(--bg)] disabled:opacity-50"
            >
              {cooldown > 0 ? `ارسال مجدد کد (${cooldown} ثانیه)` : "ارسال مجدد کد"}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep("mobile");
                setError("");
              }}
              className="w-full rounded-lg border border-[var(--border)] px-4 py-2 text-sm hover:bg-[var(--bg)]"
            >
              تغییر شماره ({mobile})
            </button>
          </form>
        )}

        {step === "profile" && (
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label htmlFor="username" className="block text-sm font-medium mb-1">
                نام کاربری
              </label>
              <input
                id="username"
                type="text"
                dir="ltr"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="firstName" className="block text-sm font-medium mb-1">
                نام
              </label>
              <input
                id="firstName"
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="lastName" className="block text-sm font-medium mb-1">
                نام خانوادگی
              </label>
              <input
                id="lastName"
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50"
            >
              {loading ? "در حال ذخیره..." : "ذخیره و ادامه"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg)]" />}>
      <LoginForm />
    </Suspense>
  );
}
