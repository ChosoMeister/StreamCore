import { getConfig } from "@/lib/config";

export interface SmsSendResult {
  ok: boolean;
  error?: string;
}

// In-memory store for test-only fake SMS adapter (never used in production)
const fakeSmsOutbox: Array<{ mobile: string; code: string; sentAt: Date }> = [];

export function getLastFakeSms(mobile?: string): { mobile: string; code: string; sentAt: Date } | undefined {
  if (!mobile) {
    return fakeSmsOutbox[fakeSmsOutbox.length - 1];
  }
  for (let i = fakeSmsOutbox.length - 1; i >= 0; i--) {
    if (fakeSmsOutbox[i].mobile === mobile) {
      return fakeSmsOutbox[i];
    }
  }
  return undefined;
}

export function clearFakeSmsOutbox(): void {
  fakeSmsOutbox.length = 0;
}

let fakeFailureMode = false;
export function setFakeSmsFailure(fail: boolean): void {
  fakeFailureMode = fail;
}

export async function sendOtpSms(mobileE164: string, code: string): Promise<SmsSendResult> {
  const config = getConfig();

  if (config.SMS_PROVIDER === "fake") {
    if (config.NODE_ENV === "production") {
      throw new Error("Fake SMS provider is forbidden in production");
    }
    if (fakeFailureMode) {
      return { ok: false, error: "Fake SMS provider outage" };
    }
    fakeSmsOutbox.push({ mobile: mobileE164, code, sentAt: new Date() });
    if (config.NODE_ENV === "development") {
      console.log(`[DEV FAKE SMS] mobile=${mobileE164} code=${code}`);
    }
    return { ok: true };
  }

  // Kavenegar VerifyLookup or direct sms/send HTTPS API
  // Redact API key and OTP code from any logs
  const url = config.KAVENEGAR_TEMPLATE
    ? new URL(
        `https://api.kavenegar.com/v1/${encodeURIComponent(config.KAVENEGAR_API_KEY)}/verify/lookup.json`
      )
    : new URL(
        `https://api.kavenegar.com/v1/${encodeURIComponent(config.KAVENEGAR_API_KEY)}/sms/send.json`
      );
  url.searchParams.set("receptor", mobileE164);
  if (config.KAVENEGAR_TEMPLATE) {
    url.searchParams.set("token", code);
    url.searchParams.set("template", config.KAVENEGAR_TEMPLATE);
  } else {
    url.searchParams.set("sender", config.KAVENEGAR_SENDER_NUMBER);
    url.searchParams.set("message", `کد ورود شما: ${code}`);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url.toString(), {
      method: "POST",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      console.error(`[SMS] Kavenegar HTTP error status=${res.status}`);
      return { ok: false, error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as { return?: { status?: number; message?: string } };
    if (data?.return?.status !== 200) {
      console.error(`[SMS] Kavenegar API error status=${data?.return?.status ?? "unknown"}`);
      return { ok: false, error: "Provider rejected request" };
    }
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.name : "UnknownError";
    console.error(`[SMS] Kavenegar request failed: ${msg}`);
    return { ok: false, error: msg };
  }
}
