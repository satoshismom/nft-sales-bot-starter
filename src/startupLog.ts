import type { BotConfig } from "./config.js";
import { hasEnabledAlchemyFallback, hasOpenSeaSalesSource } from "./config.js";
import { storagePaths } from "./store.js";

export function formatStartupLog(config: BotConfig): string {
  return [
    "CC0mon Sales Bot starting",
    `  bot mode: ${config.dryRun ? "dry-run" : "live"}`,
    `  poll interval: ${config.pollIntervalSeconds} seconds`,
    `  OpenSea primary source enabled: ${hasOpenSeaSalesSource(config) ? "yes" : "no"}`,
    `  Alchemy fallback enabled: ${hasEnabledAlchemyFallback(config) ? "yes" : "no"}`,
    `  source order: ${formatSourceOrder(config)}`,
    `  start mode: ${config.startMode}`,
    `  X posting enabled: ${config.dryRun ? "no" : "yes"}`,
    `  data directory: ${storagePaths.dataDir}`,
    `  posted store: ${storagePaths.posted}`,
  ].join("\n");
}

function formatSourceOrder(config: BotConfig): string {
  const sources: string[] = [];

  if (hasOpenSeaSalesSource(config)) {
    sources.push("OpenSea primary");
  }

  if (hasEnabledAlchemyFallback(config)) {
    sources.push("Alchemy optional fallback/debug");
  }

  return sources.length > 0 ? sources.join(" -> ") : "none configured";
}
