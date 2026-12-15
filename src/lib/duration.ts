import type { Locale } from "./i18n";

export function formatDuration(ms: number, locale: Locale) {
  const seconds = Math.round(ms / 1000);
  if (seconds <= 0) return "";
  const unit = seconds < 60 ? "second" : "minute";
  return new Intl.NumberFormat(locale, { style: "unit", unit }).format(
    unit === "second" ? seconds : Math.round(seconds / 60)
  );
}
