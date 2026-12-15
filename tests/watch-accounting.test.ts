import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { setupTestEnv, resetTestDatabase } from "./helpers/test-env";
import { closeDb } from "@/db";
import { mergeIntervals, sumMergedRanges, computeCoveragePercent } from "@/modules/playback/accounting";

describe("Increment 4: Watch Accounting & Coverage", () => {
  beforeEach(async () => {
    setupTestEnv();
    await resetTestDatabase();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("Acceptance 11: watching 0-10s twice then 90-100s on a 100s video gives 20% coverage", () => {
    let ranges = mergeIntervals([], [0, 10000]);
    ranges = mergeIntervals(ranges, [0, 10000]);
    ranges = mergeIntervals(ranges, [90000, 100000]);

    const coveredMs = sumMergedRanges(ranges);
    expect(coveredMs).toBe(20000);
    expect(computeCoveragePercent(coveredMs, 100000)).toBe(20);
  });

  it("Acceptance 12: covering 50s of 100s and 0s of 400s gives 10% course coverage, not 25%", () => {
    const totalCovered = 50000 + 0;
    const totalDuration = 100000 + 400000;
    expect(computeCoveragePercent(totalCovered, totalDuration)).toBe(10);
  });
});
