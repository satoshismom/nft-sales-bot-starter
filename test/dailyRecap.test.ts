import { describe, expect, it } from "vitest";
import type { BotConfig } from "../src/config.js";
import { buildDailyRecap } from "../src/dailyRecap.js";
import { sale } from "./helpers.js";

const baseConfig: BotConfig = {
  openseaApiKey: "opensea-key",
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

describe("daily recap", () => {
  it("computes from the full timezone day OpenSea window", async () => {
    const requestedWindows: Array<{ after?: number; before?: number }> = [];
    const recap = await buildDailyRecap(baseConfig, {
      now: new Date("2026-06-06T16:00:00.000Z"),
      fetchOpenSeaDetailed: async (_config, options) => {
        requestedWindows.push({ after: options.after, before: options.before });

        return {
          sales: [
            sale({ tokenId: "11", priceEth: 0.5, currency: "WETH" }),
            sale({ tokenId: "22", priceEth: 0.8, currency: "ETH" }),
          ],
          rawEventCount: 2,
          normalizedSaleCount: 2,
          skippedEvents: {},
          pagesFetched: 1,
        };
      },
      fetchCollectionStats: async () => ({ floorEth: 0.44, holders: 1874 }),
    });

    expect(recap.window.date).toBe("2026-06-06");
    expect(requestedWindows).toEqual([
      {
        after: Date.UTC(2026, 5, 6, 4, 0, 0) / 1000,
        before: Date.UTC(2026, 5, 7, 4, 0, 0) / 1000,
      },
    ]);
    expect(recap.stats.salesCount).toBe(2);
    expect(recap.stats.volumeEth).toBe(1.3);
    expect(recap.stats.volumeLabel).toBe("ETH volume");
    expect(recap.stats.highestSale?.tokenId).toBe("22");
    expect(recap.stats.floorEth).toBe(0.44);
    expect(recap.stats.holders).toBe(1874);
  });
});
