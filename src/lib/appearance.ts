import type { CSSProperties } from "react";

export const DEFAULT_BRAND_COLOR = "#881337";

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

export function contrastRatio(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function brandStyles(value: string): CSSProperties {
  const brand = /^#[0-9a-f]{6}$/i.test(value) ? value : DEFAULT_BRAND_COLOR;
  const white = contrastRatio(brand, "#ffffff");
  const black = contrastRatio(brand, "#000000");
  const lightInk = Math.min(contrastRatio(brand, "#ffffff"), contrastRatio(brand, "#f9fafb")) >= 4.5;
  const darkInk = Math.min(contrastRatio(brand, "#09090b"), contrastRatio(brand, "#18181b")) >= 4.5;

  return {
    "--brand-color": brand,
    "--brand-fg": white >= black ? "#ffffff" : "#000000",
    "--brand-ink-light": lightInk ? brand : DEFAULT_BRAND_COLOR,
    "--brand-ink-dark": darkInk ? brand : "#fb7185",
  } as CSSProperties;
}
