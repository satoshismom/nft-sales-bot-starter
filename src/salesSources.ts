import {
  hasEnabledAlchemyFallback,
  hasOpenSeaSalesSource,
  type BotConfig,
} from "./config.js";
import { formatBlockRangeDebug, resolveSalesBlockRange } from "./blockRange.js";
import { formatOpenSeaWindowDebug, resolveOpenSeaEventWindow } from "./openSeaWindow.js";
import { fetchRecentAlchemySales } from "./sources/alchemySales.js";
import { fetchOpenSeaSales, fetchOpenSeaSalesDetailed } from "./sources/openSeaEvents.js";
import type { NormalizedSale, StateStore } from "./types.js";
import type { OpenSeaEventWindow } from "./openSeaWindow.js";

export type SalesSourceResult = {
  source: "opensea" | "alchemy";
  sales: NormalizedSale[];
  skipped: boolean;
  error?: string;
  rawEventCount?: number;
  normalizedSaleCount?: number;
};

export type FetchSalesFromSourcesOptions = {
  limit?: number;
  debug?: boolean;
  debugLog?: (message: string) => void;
  state?: StateStore;
  nowSeconds?: number;
  openSeaOverlapSeconds?: number;
  fetchOpenSea?: typeof fetchOpenSeaSales;
  fetchAlchemy?: typeof fetchRecentAlchemySales;
};

export type FetchSalesFromSourcesResult = {
  openSeaSales: NormalizedSale[];
  alchemySales: NormalizedSale[];
  mergedSales: NormalizedSale[];
  sourceResults: SalesSourceResult[];
  openSeaWindow?: OpenSeaEventWindow;
};

export async function fetchSalesFromSources(
  config: BotConfig,
  options: FetchSalesFromSourcesOptions = {},
): Promise<FetchSalesFromSourcesResult> {
  const limit = options.limit ?? 10;
  const debugLog = options.debug ? options.debugLog ?? console.log : undefined;
  const fetchOpenSea = options.fetchOpenSea ?? fetchOpenSeaSales;
  const fetchAlchemy = options.fetchAlchemy ?? fetchRecentAlchemySales;
  const usesDefaultOpenSeaFetcher = options.fetchOpenSea === undefined;
  const usesDefaultAlchemyFetcher = options.fetchAlchemy === undefined;
  const sourceResults: SalesSourceResult[] = [];
  let openSeaSales: NormalizedSale[] = [];
  let alchemySales: NormalizedSale[] = [];
  let openSeaWindow: OpenSeaEventWindow | undefined;

  if (hasOpenSeaSalesSource(config)) {
    try {
      const window = resolveOpenSeaEventWindow(config, {
        state: options.state,
        nowSeconds: options.nowSeconds,
        overlapSeconds: options.openSeaOverlapSeconds,
      });
      openSeaWindow = window;
      debugLog?.("[OpenSea] source role: recommended primary source for CC0mon sales.");
      debugLog?.(formatOpenSeaWindowDebug(window));
      if (usesDefaultOpenSeaFetcher) {
        const openSeaResult = await fetchOpenSeaSalesDetailed(config, {
          limit,
          after: window.after,
          before: window.before,
          debug: options.debug,
          debugLog,
        });
        openSeaSales = openSeaResult.sales;
        sourceResults.push({
          source: "opensea",
          sales: openSeaSales,
          skipped: false,
          rawEventCount: openSeaResult.rawEventCount,
          normalizedSaleCount: openSeaResult.normalizedSaleCount,
        });
      } else {
        openSeaSales = await fetchOpenSea(config, {
          limit,
          after: window.after,
          before: window.before,
          debug: options.debug,
          debugLog,
        });
        sourceResults.push({
          source: "opensea",
          sales: openSeaSales,
          skipped: false,
          normalizedSaleCount: openSeaSales.length,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      debugLog?.(`[OpenSea] failed: ${message}`);
      sourceResults.push({ source: "opensea", sales: [], skipped: false, error: message });
    }
  } else {
    debugLog?.("[OpenSea] skipped: OPENSEA_API_KEY is not set.");
    sourceResults.push({ source: "opensea", sales: [], skipped: true });
  }

  if (hasEnabledAlchemyFallback(config)) {
    try {
      debugLog?.("[Alchemy] source role: optional fallback/debug source for CC0mon.");
      const range = usesDefaultAlchemyFetcher ? await resolveSalesBlockRange(config) : null;
      if (range) {
        debugLog?.(formatBlockRangeDebug(range));
      }

      alchemySales = await fetchAlchemy(config, {
        order: "desc",
        limit,
        fromBlock: range?.fromBlock,
        toBlock: range?.toBlock,
        debug: options.debug,
        debugLog,
      });
      sourceResults.push({ source: "alchemy", sales: alchemySales, skipped: false });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      debugLog?.(`[Alchemy] failed: ${message}`);
      sourceResults.push({ source: "alchemy", sales: [], skipped: false, error: message });
    }
  } else if (!config.enableAlchemyFallback) {
    debugLog?.("[Alchemy] fallback disabled by ENABLE_ALCHEMY_FALLBACK=false");
    sourceResults.push({ source: "alchemy", sales: [], skipped: true });
  } else {
    debugLog?.("[Alchemy] skipped: set both ALCHEMY_API_KEY and ETH_RPC_URL to enable it.");
    sourceResults.push({ source: "alchemy", sales: [], skipped: true });
  }

  const mergedSales = mergeNormalizedSales([openSeaSales, alchemySales]).slice(0, limit);

  debugLog?.(`[Sources] OpenSea result count: ${openSeaSales.length}`);
  debugLog?.(`[Sources] Alchemy result count: ${alchemySales.length}`);
  debugLog?.(`[Sources] merged normalized count: ${mergedSales.length}`);

  return {
    openSeaSales,
    alchemySales,
    mergedSales,
    sourceResults,
    openSeaWindow,
  };
}

export function mergeNormalizedSales(sourceSales: NormalizedSale[][]): NormalizedSale[] {
  const merged: NormalizedSale[] = [];
  const seen = new Set<string>();

  for (const sales of sourceSales) {
    for (const sale of sales) {
      const key = dedupeKey(sale);
      if (seen.has(key)) {
        continue;
      }

      seen.add(key);
      merged.push(sale);
    }
  }

  return merged;
}

function dedupeKey(sale: NormalizedSale): string {
  const txHash = sale.txHash.toLowerCase();
  if (txHash.startsWith("0x")) {
    return `${txHash}:${sale.tokenId}`;
  }

  return sale.saleId.toLowerCase();
}
