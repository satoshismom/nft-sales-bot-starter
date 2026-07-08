import { describe, expect, it } from "vitest";
import { resolveOpenSeaEventWindow } from "../src/openSeaWindow.js";
import type { BotConfig } from "../src/config.js";
import type { StateStore } from "../src/types.js";

const baseConfig: BotConfig = {
  openseaApiKey: "opensea-secret",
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

const baseState: StateStore = {
  lastProcessedBlock: null,
  lastRunAt: null,
  lastRecapDate: null,
  openSeaLastCheckedTimestamp: null,
  openSeaStartupTimestamp: null,
};

describe("OpenSea event window", () => {
  it("initializes latest mode from startup time without backfilling old events", () => {
    expect(resolveOpenSeaEventWindow(baseConfig, 1000)).toEqual({
      mode: "latest",
      after: 1000,
      before: 1000,
      backfillBlocks: 0,
      overlapSeconds: 120,
      startupTimestamp: 1000,
      previousLastCheckedTimestamp: null,
      nextLastCheckedTimestamp: 1000,
      shouldAdvanceState: true,
      initializedFromStartup: true,
    });
  });

  it("does not reset latest mode after to the current timestamp on each poll", () => {
    expect(
      resolveOpenSeaEventWindow(baseConfig, {
        state: {
          ...baseState,
          openSeaLastCheckedTimestamp: 2000,
          openSeaStartupTimestamp: 1000,
        },
        nowSeconds: 2060,
      }),
    ).toEqual({
      mode: "latest",
      after: 1880,
      before: 2060,
      backfillBlocks: 0,
      overlapSeconds: 120,
      startupTimestamp: 1000,
      previousLastCheckedTimestamp: 2000,
      nextLastCheckedTimestamp: 2060,
      shouldAdvanceState: true,
      initializedFromStartup: false,
    });
  });

  it("clamps overlap to startup so first live launch does not backfill older sales", () => {
    expect(
      resolveOpenSeaEventWindow(baseConfig, {
        state: {
          ...baseState,
          openSeaLastCheckedTimestamp: 1000,
          openSeaStartupTimestamp: 1000,
        },
        nowSeconds: 1060,
      }),
    ).toMatchObject({
      mode: "latest",
      after: 1000,
      before: 1060,
      overlapSeconds: 120,
    });
  });

  it("uses a testing backfill window when BACKFILL_BLOCKS is set", () => {
    expect(resolveOpenSeaEventWindow({ ...baseConfig, backfillBlocks: 100 }, 2000)).toEqual({
      mode: "backfill",
      after: 800,
      before: 2000,
      backfillBlocks: 100,
      approxSeconds: 1200,
      shouldAdvanceState: false,
    });
  });

  it("uses a one-day testing window for explicit backfill mode without blocks", () => {
    expect(
      resolveOpenSeaEventWindow({ ...baseConfig, startMode: "backfill" }, 90_000),
    ).toEqual({
      mode: "backfill",
      after: 3600,
      before: 90_000,
      backfillBlocks: 0,
      approxSeconds: 86_400,
      shouldAdvanceState: false,
    });
  });
});
