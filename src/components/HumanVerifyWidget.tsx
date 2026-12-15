"use client";

import { Check, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { solvePowChallenge } from "@/lib/pow";

type VerifyStatus = "idle" | "solving" | "verified" | "error";

export function HumanVerifyWidget({
  idleLabel,
  solvingLabel,
  verifiedLabel,
  errorLabel,
  resetKey,
  onVerify,
}: {
  idleLabel: string;
  solvingLabel: string;
  verifiedLabel: string;
  errorLabel: string;
  resetKey: number;
  onVerify: (token: string | null) => void;
}) {
  const [status, setStatus] = useState<VerifyStatus>("idle");
  const [honeypot, setHoneypot] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const expiryRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (expiryRef.current !== null) {
      window.clearTimeout(expiryRef.current);
      expiryRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearTimers();
    setStatus("idle");
    onVerify(null);
  }, [resetKey, clearTimers, onVerify]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  async function startVerification() {
    if (status === "solving" || status === "verified") return;

    clearTimers();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus("solving");
    onVerify(null);

    try {
      const challengeRes = await fetch("/api/auth/challenge", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!challengeRes.ok) throw new Error("Challenge failed");
      const data = (await challengeRes.json()) as {
        challenge_id: string;
        salt: string;
        difficulty: number;
      };

      const solved = await solvePowChallenge(data.salt, data.difficulty, controller.signal);
      if (solved.elapsedMs < 180) {
        await new Promise((r) => setTimeout(r, 180 - solved.elapsedMs));
      }
      if (controller.signal.aborted) return;

      const verifyRes = await fetch("/api/auth/verify-challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          challenge_id: data.challenge_id,
          nonce: solved.nonce,
          elapsed_ms: Math.max(solved.elapsedMs, 180),
          honeypot,
        }),
      });
      if (!verifyRes.ok) throw new Error("Verify failed");
      const verified = (await verifyRes.json()) as { verification_token: string };

      setStatus("verified");
      onVerify(verified.verification_token);
      expiryRef.current = window.setTimeout(() => {
        setStatus("idle");
        onVerify(null);
      }, 170_000);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setStatus("error");
      onVerify(null);
    }
  }

  return (
    <div className="w-full">
      <input
        type="text"
        name="website_url"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={honeypot}
        onChange={(e) => setHoneypot(e.target.value)}
        className="pointer-events-none absolute -left-[9999px] h-0 w-0 opacity-0"
      />
      <button
        type="button"
        onClick={() => void startVerification()}
        disabled={status === "solving" || status === "verified"}
        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-sm transition-colors ${
          status === "verified"
            ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            : status === "error"
              ? "border-red-500/50 bg-red-500/10 text-red-600 dark:text-red-400"
              : "border-[var(--border)] bg-[var(--surface-2,rgba(255,255,255,0.04))] hover:border-purple-500/50"
        }`}
      >
        <span className="flex items-center gap-3">
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-md border ${
              status === "verified"
                ? "border-emerald-500 bg-emerald-500 text-white"
                : status === "error"
                  ? "border-red-500 text-red-500"
                  : "border-[var(--border)] bg-transparent"
            }`}
          >
            {status === "solving" && <Loader2 className="h-4 w-4 animate-spin" />}
            {status === "verified" && <Check className="h-4 w-4" />}
            {status === "error" && <RefreshCw className="h-3.5 w-3.5" />}
          </span>
          <span className="font-medium">
            {status === "idle" && idleLabel}
            {status === "solving" && solvingLabel}
            {status === "verified" && verifiedLabel}
            {status === "error" && errorLabel}
          </span>
        </span>
        <ShieldCheck className="h-5 w-5 opacity-60" aria-hidden="true" />
      </button>
    </div>
  );
}
