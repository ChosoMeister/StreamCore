"use client";

import { Brand } from "./ui/Brand";
import { OrchidAnimatedMark } from "./ui/OrchidCurves";
import { ArrowRight, Globe2, Smartphone, SunMoon } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { HumanVerifyWidget } from "@/components/HumanVerifyWidget";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { getMessages, type Locale } from "@/lib/i18n";

type Step = "mobile" | "otp" | "profile";
type FieldName = "mobile" | "code" | "username" | "firstName" | "lastName";
type LoginError = { field?: FieldName; message: string };

export function LoginForm({ locale, brandName, logo }: { locale: Locale; brandName?: string; logo?: string | null }) {
  const router = useRouter();
  const returnTo = useSearchParams()?.get("returnTo") || "/";
  const t = getMessages(locale);
  const number = new Intl.NumberFormat(locale);
  const [step, setStep] = useState<Step>("mobile");
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [username, setUsername] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [verifiedReturnTo, setVerifiedReturnTo] = useState("/");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<LoginError | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [verifyResetKey, setVerifyResetKey] = useState(0);
  const handleVerifyChange = useCallback((token: string | null) => {
    setVerificationToken(token);
  }, []);
  const firstField = useRef<HTMLInputElement>(null);
  const focusNextStep = useRef(false);
  const cooldownActive = cooldown > 0;

  useEffect(() => {
    if (!cooldownActive) return;
    const timer = window.setInterval(() => setCooldown((remaining) => Math.max(0, remaining - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldownActive]);

  useEffect(() => {
    if (focusNextStep.current) {
      firstField.current?.focus();
      focusNextStep.current = false;
    }
  }, [step]);

  function goToStep(nextStep: Step) {
    setError(null);
    focusNextStep.current = true;
    setStep(nextStep);
  }

  async function handleRequestOtp(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile, verificationToken }),
      });
      const data = await res.json().catch(() => null);
      const retryAfter = data?.retryAfterSec;
      if (typeof retryAfter === "number" && retryAfter > 0) setCooldown(retryAfter);
      if (!res.ok) {
        setVerifyResetKey((k) => k + 1);
        if (res.status === 400 && data?.code === "CAPTCHA_INVALID") setError({ message: t.captchaError });
        else if (res.status === 400) setError({ field: "mobile", message: t.mobileError });
        else if (res.status === 429) setError({ message: retryAfter ? t.resendWait : t.rateLimited });
        else setError({ message: t.sendCodeError });
        return;
      }
      setCode("");
      if (step === "otp") firstField.current?.focus();
      else goToStep("otp");
    } catch {
      setError({ message: t.networkError });
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile, code, returnTo }),
      });
      if (!res.ok) {
        if (res.status === 400) setError({ field: "code", message: t.otpError });
        else if (res.status === 403) setError({ message: t.suspended });
        else if (res.status === 429) setError({ message: t.rateLimited });
        else setError({ message: t.networkError });
        return;
      }
      const data = await res.json();
      const destination = data.returnTo || "/";
      if (data.isNewUser) {
        setVerifiedReturnTo(destination);
        setUsername(data.user?.username || "");
        setFirstName(data.user?.firstName || "");
        setLastName(data.user?.lastName || "");
        goToStep("profile");
      } else {
        router.push(destination);
        router.refresh();
      }
    } catch {
      setError({ message: t.networkError });
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveProfile(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, firstName, lastName }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        const fieldErrors = data?.issues?.fieldErrors;
        if (res.status === 409) setError({ field: "username", message: t.usernameTaken });
        else if (fieldErrors?.username?.length) setError({ field: "username", message: t.usernameError });
        else if (fieldErrors?.firstName?.length) setError({ field: "firstName", message: t.firstNameError });
        else if (fieldErrors?.lastName?.length) setError({ field: "lastName", message: t.lastNameError });
        else setError({ message: t.profileError });
        return;
      }
      router.push(verifiedReturnTo);
      router.refresh();
    } catch {
      setError({ message: t.networkError });
    } finally {
      setLoading(false);
    }
  }

  function fieldError(field: FieldName) {
    return error?.field === field ? error.message : undefined;
  }

  const otherLocale = locale === "fa" ? "en" : "fa";

  return (
    <main className="entry">
      <header className="flex items-center justify-between gap-4">
        <Brand name={brandName || t.appName} logo={logo} />
        <div className="flex items-center gap-2">
          <Button
            variant="icon"
            aria-label={t.themeToggle}
            onClick={() => {
              const isDark = document.documentElement.classList.toggle("dark");
              document.cookie = `sc_theme=${isDark ? "dark" : "light"}; path=/; max-age=31536000; SameSite=Lax`;
            }}
          >
            <SunMoon size={18} />
          </Button>
          <Button
            variant="secondary"
            lang={otherLocale}
            onClick={() => {
              document.cookie = `sc_locale=${otherLocale}; path=/; max-age=31536000; SameSite=Lax`;
              setError(null);
              router.refresh();
            }}
          >
            <Globe2 size={16} /> {t.langToggle}
          </Button>
        </div>
      </header>
      <div className="landscape flex flex-col items-center justify-center p-8 text-white/90" aria-hidden="true">
        <OrchidAnimatedMark />
        <span className="mt-4 text-sm font-medium tracking-widest uppercase opacity-80">
          Orchid Pharmed
        </span>
      </div>
      <div className="entry-form">
        <div className="mb-8">
          <h1 className="text-3xl font-bold leading-snug">{step === "profile" ? t.profileTitle : t.loginTitle}</h1>
          <p className="mt-3 text-[15px] leading-7 text-[var(--muted)]">
            {step === "mobile" && t.loginSubtitle}
            {step === "otp" && <>{t.otpSubtitle} <bdi dir="ltr">{mobile}</bdi></>}
            {step === "profile" && t.profileSubtitle}
          </p>
        </div>

        {error && !error.field && <StatusMessage tone="error" className="mb-4">{error.message}</StatusMessage>}

        {step === "mobile" && (
          <form onSubmit={handleRequestOtp} className="space-y-5">
            <div className="relative">
              <Smartphone aria-hidden="true" className="pointer-events-none absolute top-[46px] left-4 text-[var(--muted)]" size={20} />
              <TextField controlClassName="pl-12 tracking-wider" ref={firstField} id="mobile" label={t.mobileLabel} type="tel" dir="ltr"
                autoComplete="tel" required value={mobile} placeholder={t.mobilePlaceholder}
                error={fieldError("mobile")} onChange={(e) => setMobile(e.target.value)}
              />
            </div>
            <HumanVerifyWidget
              idleLabel={t.humanVerifyIdle}
              solvingLabel={t.humanVerifySolving}
              verifiedLabel={t.humanVerifyVerified}
              errorLabel={t.humanVerifyError}
              resetKey={verifyResetKey}
              onVerify={handleVerifyChange}
            />
            <Button type="submit" disabled={loading || !verificationToken} className="w-full">
              {loading ? t.sending : t.sendCode} <ArrowRight aria-hidden="true" className="rtl:rotate-180" size={18} />
            </Button>
          </form>
        )}

        {step === "otp" && (
          <form onSubmit={handleVerifyOtp} className="space-y-5">
            <TextField
              ref={firstField} id="code" label={t.codeLabel} type="text" inputMode="numeric" dir="ltr"
              autoComplete="one-time-code" required value={code} placeholder={t.codePlaceholder}
              error={fieldError("code")} onChange={(e) => setCode(e.target.value)}
              controlClassName="text-center text-lg tracking-widest"
            />
            <HumanVerifyWidget
              idleLabel={t.humanVerifyIdle}
              solvingLabel={t.humanVerifySolving}
              verifiedLabel={t.humanVerifyVerified}
              errorLabel={t.humanVerifyError}
              resetKey={verifyResetKey}
              onVerify={handleVerifyChange}
            />
            <Button type="submit" disabled={loading || !verificationToken} className="w-full">
              {loading ? t.verifying : t.verifyCode}
            </Button>
            <Button variant="secondary" disabled={cooldownActive || loading} onClick={handleRequestOtp} className="w-full">
              {cooldownActive ? `${t.resendCode} (${number.format(cooldown)})` : t.resendCode}
            </Button>
            <Button variant="secondary" disabled={loading} onClick={() => goToStep("mobile")} className="w-full">
              {t.changeMobile}
            </Button>
          </form>
        )}

        {step === "profile" && (
          <form onSubmit={handleSaveProfile} className="space-y-5">
            <TextField
              ref={firstField} id="username" label={t.username} dir="ltr" autoComplete="username"
              required value={username} onChange={(e) => setUsername(e.target.value)} error={fieldError("username")}
            />
            <TextField
              id="firstName" label={t.firstName} autoComplete="given-name" required
              value={firstName} onChange={(e) => setFirstName(e.target.value)} error={fieldError("firstName")}
            />
            <TextField
              id="lastName" label={t.lastName} autoComplete="family-name" required
              value={lastName} onChange={(e) => setLastName(e.target.value)} error={fieldError("lastName")}
            />
            <HumanVerifyWidget
              idleLabel={t.humanVerifyIdle}
              solvingLabel={t.humanVerifySolving}
              verifiedLabel={t.humanVerifyVerified}
              errorLabel={t.humanVerifyError}
              resetKey={verifyResetKey}
              onVerify={handleVerifyChange}
            />
            <Button type="submit" disabled={loading || !verificationToken} className="w-full">
              {loading ? t.savingProfile : t.saveProfile}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
