import { setTimeout as sleep } from "node:timers/promises";
import { getPool } from "../src/db";
import { processExport } from "../src/modules/reports/jobs";
import { rollupDays } from "../src/modules/reports/rollup";

async function run() {
  let nextMaintenance = 0;
  while (true) {
    try {
      const worked = await processExport();
      if (Date.now() >= nextMaintenance) {
        await getPool().query("DELETE FROM report_jobs WHERE created <= now()-interval '30 minutes'");
        nextMaintenance = Date.now() + (await rollupDays() ? 1000 : 60000);
      }
      if (!worked) await sleep(1500);
    } catch (error) {
      console.error("Report worker failed", error instanceof Error ? error.message : "unknown");
      await sleep(5000);
    }
  }
}
void run();
