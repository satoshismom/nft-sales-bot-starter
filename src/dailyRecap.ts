import type { BotConfig } from "./config.js";
import { computeRecapStats } from "./recap.js";
import { getTodayRecapWindow, type RecapWindow } from "./recapWindow.js";
import { fetchOpenSeaStats, type CollectionStats } from "./sources/openseaStats.js";
import {
  fetchOpenSeaSalesDetailed,
  type FetchOpenSeaSalesDetailedResult,
  type FetchOpenSeaSalesOptions,
} from "./sources/openSeaEvents.js";
import type { RecapStats } from "./types.js";

export type BuildDailyRecapOptions = {
  now?: Date;
  debug?: boolean;
  debugLog?: (message: string) => void;
  limit?: number;
  maxPages?: number;
  fetchOpenSeaDetailed?: (
    config: BotConfig,
    options: FetchOpenSeaSalesOptions,
  ) => Promise<FetchOpenSeaSalesDetailedResult>;
  fetchCollectionStats?: (config: BotConfig) => Promise<CollectionStats | null>;
};

export type DailyRecapResult = {
  window: RecapWindow;
  openSea: FetchOpenSeaSalesDetailedResult;
  collectionStats: CollectionStats | null;
  stats: RecapStats;
};

export async function buildDailyRecap(
  config: BotConfig,
  options: BuildDailyRecapOptions = {},
): Promise<DailyRecapResult> {
  if (!config.openseaApiKey) {
    throw new Error("Daily recap requires OPENSEA_API_KEY for a retrospective OpenSea query.");
  }

  const window = getTodayRecapWindow(config.timezone, options.now);
  const fetchDetailed = options.fetchOpenSeaDetailed ?? fetchOpenSeaSalesDetailed;
  const fetchStats = options.fetchCollectionStats ?? fetchOpenSeaStats;
  const openSea = await fetchDetailed(config, {
    limit: options.limit ?? 5_000,
    maxPages: options.maxPages ?? 25,
    after: window.startTimestamp,
    before: window.endTimestamp,
    debug: options.debug,
    debugLog: options.debugLog,
  });
  const collectionStats = await fetchStats(config);
  const stats = computeRecapStats(openSea.sales, collectionStats);

  return {
    window,
    openSea,
    collectionStats,
    stats,
  };
}
