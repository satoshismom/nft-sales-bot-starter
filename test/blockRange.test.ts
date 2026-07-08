import { describe, expect, it } from "vitest";
import { computeSalesBlockRange } from "../src/blockRange.js";
import type { BotConfig } from "../src/config.js";

const baseConfig: BotConfig = {
  collectionContractAddress: "0xeeb036dbbd3039429c430657ed9836568da79d5f",
  openseaCollectionSlug: "cc0mon",
  cc0monApiBase: "https://api.cc0mon.com",
  collectionUrl: "https://opensea.io/collection/cc0mon",
  recapUrl: "https://cc0mon.com",
  dryRun: true,
  pollIntervalSeconds: 300,
  confirmations: 12,
  enableAlchemyFallback: false,
  startMode: "latest",
  backfillBlocks: 0,
  dailyRecapTime: "23:59",
  timezone: "America/New_York",
  includeLinks: true,
  allowLiveBackfill: false,
};

describe("sales block range", () => {
  it("does not backfill old blocks in latest mode with zero backfill blocks", () => {
    const range = computeSalesBlockRange(baseConfig, 1000n);

    expect(range.currentBlock).toBe(1000n);
    expect(range.fromBlock).toBe(988n);
    expect(range.toBlock).toBe(988n);
    expect(range.backfillBlocks).toBe(0);
    expect(range.startMode).toBe("latest");
  });

  it("uses the requested backfill window when BACKFILL_BLOCKS is set", () => {
    const range = computeSalesBlockRange({ ...baseConfig, backfillBlocks: 100 }, 1000n);

    expect(range.fromBlock).toBe(888n);
    expect(range.toBlock).toBe(988n);
  });

  it("queries from genesis only in explicit backfill mode with zero backfill blocks", () => {
    const range = computeSalesBlockRange({ ...baseConfig, startMode: "backfill" }, 1000n);

    expect(range.fromBlock).toBe(0n);
    expect(range.toBlock).toBe(988n);
  });
});
