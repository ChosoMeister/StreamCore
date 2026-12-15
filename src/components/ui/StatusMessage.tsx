import type { ReactNode } from "react";
import { twMerge } from "tailwind-merge";

const tones = {
  neutral: "border-[var(--border)] bg-[var(--card)] text-[var(--fg)]",
  error: "border-[var(--error-border)] bg-[var(--error-bg)] text-[var(--error-fg)]",
  success: "border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success-fg)]",
};

export function StatusMessage({
  children, tone = "neutral", className, announce = true,
}: { children: ReactNode; tone?: keyof typeof tones; className?: string; announce?: boolean }) {
  return (
    <div
      role={announce ? (tone === "error" ? "alert" : "status") : undefined}
      className={twMerge("rounded-xl border px-4 py-3 text-sm", tones[tone], className)}
    >
      {children}
    </div>
  );
}
