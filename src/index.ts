import { loadConfig } from "./config.js";
import { runDryRun } from "./dryRun.js";
import { formatStartupLog } from "./startupLog.js";

const config = loadConfig();
let shouldStop = false;

console.log(formatStartupLog(config));

process.on("SIGINT", () => {
  shouldStop = true;
  console.log("Received SIGINT. Stopping after current pass.");
});

process.on("SIGTERM", () => {
  shouldStop = true;
  console.log("Received SIGTERM. Stopping after current pass.");
});

while (!shouldStop) {
  const startedAt = Date.now();
  await runDryRun();

  if (shouldStop) {
    break;
  }

  const waitMs = nextPollDelayMs(config.pollIntervalSeconds, startedAt);
  console.log(`Next poll in ${Math.round(waitMs / 1000)} seconds.`);
  await sleep(waitMs);
}

console.log("CC0mon Sales Bot stopped.");

function nextPollDelayMs(intervalSeconds: number, startedAt: number): number {
  const intervalMs = Math.max(1, intervalSeconds) * 1000;
  const elapsedMs = Date.now() - startedAt;
  return Math.max(0, intervalMs - elapsedMs);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
