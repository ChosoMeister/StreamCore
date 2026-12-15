const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function normalizeDigits(input: string): string {
  let out = "";
  for (const ch of input) {
    const pIdx = PERSIAN_DIGITS.indexOf(ch);
    if (pIdx !== -1) {
      out += String(pIdx);
      continue;
    }
    const aIdx = ARABIC_DIGITS.indexOf(ch);
    if (aIdx !== -1) {
      out += String(aIdx);
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * Normalizes Iranian mobile numbers to E.164 (+989XXXXXXXXX).
 * Accepts: 09123456789, 9123456789, +989123456789, 00989123456789,
 * with Persian/Arabic digits, spaces, hyphens, or parentheses.
 */
export function normalizeIranMobile(raw: string): string | null {
  const digitsOnly = normalizeDigits(raw).replace(/[\s\-()]/g, "");
  let national = "";

  if (/^\+989\d{9}$/.test(digitsOnly)) {
    national = digitsOnly.slice(3);
  } else if (/^00989\d{9}$/.test(digitsOnly)) {
    national = digitsOnly.slice(4);
  } else if (/^989\d{9}$/.test(digitsOnly)) {
    national = digitsOnly.slice(2);
  } else if (/^09\d{9}$/.test(digitsOnly)) {
    national = digitsOnly.slice(1);
  } else if (/^9\d{9}$/.test(digitsOnly)) {
    national = digitsOnly;
  } else {
    return null;
  }

  return `+98${national}`;
}
