import { describe, expect, it } from "vitest";
import type { BotConfig } from "../src/config.js";
import { fetchSalesFromSources, mergeNormalizedSales } from "../src/salesSources.js";
import { sale } from "./helpers.js";

const baseConfig: BotConfig = {
  openseaApiKey: "opensea-key",
  alchemyApiKey: "alchemy-key",
  ethRpcUrl: "https://example.invalid",
  collectionContractAddress: "0xeeb036dbbd3039429c430657ed9836568da79d5f",
  openseaCollectionSlug: "cc0mon",
  cc0monApiBase: "https://api.cc0mon.com",
  collectionUrl: "https://opensea.io/collection/cc0mon",
  recapUrl: "https://cc0mon.com",
  dryRun: true,
  pollIntervalSeconds: 60,
  confirmations: 12,
  enableAlchemyFallback: false,
  startMode: "latest",
  backfillBlocks: 0,
  dailyRecapTime: "23:59",
  timezone: "America/New_York",
  includeLinks: true,
  allowLiveBackfill: false,
};

describe("sales source merging", () => {
  it("keeps OpenSea first and dedupes same tx/token sales from secondary sources", () => {
    const openSeaSale = sale({
      saleId: "opensea:0xabc:420",
      txHash: "0xabc",
      tokenId: "420",
      marketplace: "opensea",
    });
    const alchemyDuplicate = sale({
      saleId: "0xabc:1:0:420",
      txHash: "0xabc",
      tokenId: "420",
      marketplace: "seaport",
    });
    const alchemyOther = sale({
      saleId: "0xdef:1:0:421",
      txHash: "0xdef",
      tokenId: "421",
    });

    expect(mergeNormalizedSales([[openSeaSale], [alchemyDuplicate, alchemyOther]])).toEqual([
      openSeaSale,
      alchemyOther,
    ]);
  });

  it("preserves OpenSea primary ordering before Alchemy fallback sales", () => {
    const openSeaSale = sale({ saleId: "opensea:1", txHash: "0xopen", tokenId: "1" });
    const alchemySale = sale({ saleId: "alchemy:2", txHash: "0xalchemy", tokenId: "2" });

    expect(mergeNormalizedSales([[openSeaSale], [alchemySale]])).toEqual([
      openSeaSale,
      alchemySale,
    ]);
  });

  it("skips Alchemy source fetching when fallback is disabled", async () => {
    const logs: string[] = [];
    let alchemyCalled = false;
    const openSeaSale = sale({ saleId: "opensea:1", txHash: "0xopen", tokenId: "1" });
    const result = await fetchSalesFromSources(baseConfig, {
      debug: true,
      debugLog: (message) => logs.push(message),
      fetchOpenSea: async () => [openSeaSale],
      fetchAlchemy: async () => {
        alchemyCalled = true;
        return [sale({ saleId: "alchemy:2", txHash: "0xalchemy", tokenId: "2" })];
      },
    });

    expect(alchemyCalled).toBe(false);
    expect(result.openSeaSales).toEqual([openSeaSale]);
    expect(result.alchemySales).toEqual([]);
    expect(result.mergedSales).toEqual([openSeaSale]);
    expect(logs).toContain("[Alchemy] fallback disabled by ENABLE_ALCHEMY_FALLBACK=false");
  });

  it("passes the stateful OpenSea overlap window to latest polling", async () => {
    const openSeaSale = sale({ saleId: "opensea:1", txHash: "0xopen", tokenId: "1" });
    const requestedWindows: Array<{ after?: number; before?: number }> = [];
    const result = await fetchSalesFromSources(baseConfig, {
      debug: false,
      nowSeconds: 2060,
      state: {
        lastProcessedBlock: null,
        lastRunAt: null,
        lastRecapDate: null,
        openSeaLastCheckedTimestamp: 2000,
        openSeaStartupTimestamp: 1000,
      },
      fetchOpenSea: async (_config, options) => {
        requestedWindows.push({ after: options?.after, before: options?.before });
        return [openSeaSale];
      },
    });

    expect(requestedWindows).toEqual([{ after: 1880, before: 2060 }]);
    expect(result.openSeaWindow?.nextLastCheckedTimestamp).toBe(2060);
    expect(result.openSeaSales).toEqual([openSeaSale]);
  });

  it("includes Alchemy fallback when ENABLE_ALCHEMY_FALLBACK is true", async () => {
    const openSeaSale = sale({ saleId: "opensea:1", txHash: "0xopen", tokenId: "1" });
    const alchemySale = sale({ saleId: "alchemy:2", txHash: "0xalchemy", tokenId: "2" });
    const result = await fetchSalesFromSources(
      { ...baseConfig, enableAlchemyFallback: true },
      {
        debug: false,
        fetchOpenSea: async () => [openSeaSale],
        fetchAlchemy: async () => [alchemySale],
      },
    );

    expect(result.openSeaSales).toEqual([openSeaSale]);
    expect(result.alchemySales).toEqual([alchemySale]);
    expect(result.mergedSales).toEqual([openSeaSale, alchemySale]);
  });
});
