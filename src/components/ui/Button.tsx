import type { ComponentProps } from "react";
import { twMerge } from "tailwind-merge";

const variants = {
  primary: "bg-[var(--primary)] text-[var(--primary-fg)] hover:brightness-110",
  secondary: "border border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--card)]",
  icon: "h-11 w-11 shrink-0 rounded-full p-0",
};

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof variants }) {
  return (
    <button
      {...props}
      type={type}
      className={twMerge(
        "inline-flex min-h-11 items-center justify-center gap-2 transition rounded-xl px-4 py-2 text-sm font-medium cursor-pointer disabled:cursor-not-allowed disabled:opacity-60",
        variants[variant],
        className,
      )}
    />
  );
}
