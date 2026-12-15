import { MergedRange } from "@/db/schema";

/**
 * Merges a new [startMs, endMs] interval into sorted, non-overlapping mergedRanges.
 */
export function mergeIntervals(existing: MergedRange[], next: MergedRange): MergedRange[] {
  const [s, e] = next;
  if (e <= s || s < 0) return existing;

  const all = [...existing, [s, e] as MergedRange].sort((a, b) => a[0] - b[0]);
  const merged: MergedRange[] = [];

  for (const interval of all) {
    if (merged.length === 0) {
      merged.push([interval[0], interval[1]]);
      continue;
    }
    const last = merged[merged.length - 1];
    if (interval[0] <= last[1]) {
      last[1] = Math.max(last[1], interval[1]);
    } else {
      merged.push([interval[0], interval[1]]);
    }
  }
  return merged;
}

export function sumMergedRanges(ranges: MergedRange[]): number {
  let total = 0;
  for (const [s, e] of ranges) {
    if (e > s) total += e - s;
  }
  return total;
}

export function computeCoveragePercent(coveredMs: number, durationMs: number): number {
  if (durationMs <= 0) return 0;
  return Math.min(100, Math.round((coveredMs / durationMs) * 10000) / 100);
}
