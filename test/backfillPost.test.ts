import { describe, expect, it } from "vitest";
import type { BotConfig } from "../src/config.js";
import { BackfillPostError, runBackfillPost } from "../src/backfillPost.js";
import type { BackfillPostDeps } from "../src/backfillPost.js";
import { PUBLIC_TWEET_FOOTER } from "../src/tweets.js";
import type { PostedStore } from "../src/types.js";
import { sale } from "./helpers.js";

const baseConfig: BotConfig = {
  openseaApiKey: "opensea-key",
  collectionContractAddress: "0xeeb036dbbd3039429c430657ed9836568da79d5f",
  openseaCollectionSlug: "cc0mon",
  cc0monApiBase: "https://api.cc0mon.com",
  collectionUrl: "https://opensea.io/collection/cc0mon",
  recapUrl: "https://opensea.io/collection/cc0mon",
  dryRun: true,
  pollIntervalSeconds: 60,
  confirmations: 12,
  enableAlchemyFallback: false,
  startMode: "latest",
  backfillBlocks: 0,
  dailyRecapTime: "23:59",
  timezone: "America/New_York",
  includeLinks: false,
  allowLiveBackfill: false,
};

const liveConfig: BotConfig = {
  ...baseConfig,
  dryRun: false,
  xApiKey: "key",
  xApiSecret: "secret",
  xAccessToken: "token",
  xAccessSecret: "access-secret",
};

describe("manual backfill posting", () => {
  it("dry-run previews posts without posting or marking", async () => {
    let posterCreated = false;
    let wrotePosted = false;
    const result = await runBackfillPost(
      baseConfig,
      { hours: 6, live: false, now: new Date("2026-06-07T12:00:00.000Z"), debug: false },
      deps({
        sales: [sale({ saleId: "sale-1", tokenId: "1" })],
        createPoster: () => {
          posterCreated = true;
          throw new Error("poster should not be created in dry-run");
        },
        writePostedStore: async () => {
          wrotePosted = true;
        },
      }),
    );

    expect(result.dryRun).toBe(true);
    expect(result.postedCount).toBe(0);
    expect(result.prepared).toHaveLength(1);
    expect(posterCreated).toBe(false);
    expect(wrotePosted).toBe(false);
  });

  it("live posting requires --live and DRY_RUN=false", async () => {
    await expect(
      runBackfillPost(
        baseConfig,
        { hours: 6, live: true, now: new Date("2026-06-07T12:00:00.000Z"), debug: false },
        deps({ sales: [] }),
      ),
    ).rejects.toThrow(BackfillPostError);

    let posted = false;
    const preview = await runBackfillPost(
      liveConfig,
      { hours: 6, live: false, now: new Date("2026-06-07T12:00:00.000Z"), debug: false },
      deps({
        sales: [sale({ saleId: "sale-1", tokenId: "1" })],
        createPoster: () => ({
          async postTweetWithMedia() {
            posted = true;
            throw new Error("should not post without --live");
          },
        }),
      }),
    );

    expect(preview.dryRun).toBe(true);
    expect(posted).toBe(false);
  });

  it("refuses manual backfills over 24 hours", async () => {
    await expect(
      runBackfillPost(
        baseConfig,
        { hours: 25, live: false, now: new Date("2026-06-07T12:00:00.000Z"), debug: false },
        deps({ sales: [] }),
      ),
    ).rejects.toThrow("maximum is 24 hours");
  });

  it("groups same-transaction same-buyer sales into one sweep post", async () => {
    const result = await runBackfillPost(
      baseConfig,
      { hours: 6, live: false, now: new Date("2026-06-07T12:00:00.000Z"), debug: false },
      deps({
        sales: [
          sale({ txHash: "0xsweep", tokenId: "101", logIndex: 1 }),
          sale({ txHash: "0xsweep", tokenId: "102", logIndex: 2 }),
        ],
      }),
    );

    expect(result.groupedCandidateCount).toBe(1);
    expect(result.prepared).toHaveLength(1);
    expect(result.prepared[0]?.tweet).toContain("2x CC0mon Sweep!");
  });

  it("uses the shared species formatter in backfill previews", async () => {
    const result = await runBackfillPost(
      baseConfig,
      { hours: 6, live: false, now: new Date("2026-06-07T12:00:00.000Z"), debug: false },
      deps({
        sales: [
          sale({ txHash: "0xsweep", tokenId: "4807", logIndex: 1 }),
          sale({ txHash: "0xsweep", tokenId: "7922", logIndex: 2 }),
          sale({ txHash: "0xsweep", tokenId: "4049", logIndex: 3 }),
        ],
        resolveCc0monName: async (tokenId) =>
          tokenId === "4049" ? "Pterodoom #49" : "Hellplate #216",
      }),
    );

    expect(result.prepared[0]?.tweet).toContain("2x Hellplate #216, Pterodoom #49");
    expect(result.prepared[0]?.tweet).toContain(PUBLIC_TWEET_FOOTER);
    expect(result.prepared[0]?.tweet).not.toContain("#4807");
    expect(result.prepared[0]?.tweet).not.toContain("https://");
    expect(result.prepared[0]?.tweet).not.toContain("opensea.io");
  });

  it("skips already-posted sale IDs and sweep transaction hashes", async () => {
    const result = await runBackfillPost(
      baseConfig,
      { hours: 6, live: false, now: new Date("2026-06-07T12:00:00.000Z"), debug: false },
      deps({
        posted: {
          saleIds: ["posted-sale"],
          sweepTxHashes: ["0xpostedSweep"],
        },
        sales: [
          sale({ saleId: "posted-sale", txHash: "0xpostedSingle", tokenId: "1" }),
          sale({ txHash: "0xpostedSweep", tokenId: "2", logIndex: 1 }),
          sale({ txHash: "0xpostedSweep", tokenId: "3", logIndex: 2 }),
          sale({ saleId: "fresh-sale", txHash: "0xfresh", tokenId: "4" }),
        ],
      }),
    );

    expect(result.skippedCandidateCount).toBe(2);
    expect(result.prepared).toHaveLength(1);
    expect(result.prepared[0]?.tweet).toContain("CC0mon #4");
  });

  it("marks candidates only after a successful live X post", async () => {
    let writtenPosted: PostedStore | null = null;
    const result = await runBackfillPost(
      liveConfig,
      { hours: 6, live: true, now: new Date("2026-06-07T12:00:00.000Z"), debug: false },
      deps({
        sales: [sale({ saleId: "sale-1", tokenId: "1" })],
        writePostedStore: async (posted) => {
          writtenPosted = posted;
        },
        createPoster: () => ({
          async postTweetWithMedia(text) {
            return {
              id: "tweet-1",
              url: "https://x.com/i/web/status/tweet-1",
              text,
            };
          },
        }),
      }),
    );

    expect(result.dryRun).toBe(false);
    expect(result.postedCount).toBe(1);
    expect(writtenPosted).toEqual({
      saleIds: ["sale-1"],
      sweepTxHashes: [],
    });
  });
});

function deps(
  overrides: Partial<BackfillPostDeps> & {
    sales: ReturnType<typeof sale>[];
    posted?: PostedStore;
  },
): BackfillPostDeps {
  return {
    log: () => undefined,
    fetchOpenSeaDetailed: async (_config, _options) => ({
      sales: overrides.sales,
      rawEventCount: overrides.sales.length,
      normalizedSaleCount: overrides.sales.length,
      skippedEvents: {},
      pagesFetched: 1,
    }),
    readPostedStore: async () => overrides.posted ?? { saleIds: [], sweepTxHashes: [] },
    writePostedStore: async (_posted) => undefined,
    readEnsCache: async () => ({}),
    writeEnsCache: async () => undefined,
    displayName: async (address) => address,
    resolveCc0monName: async (tokenId) => `CC0mon #${tokenId}`,
    renderSingleSaleCard: async (candidate) => `/tmp/sale-${candidate.tokenId}.png`,
    renderSweepCard: async (candidate) => `/tmp/sweep-${candidate.txHash}.png`,
    ...overrides,
  };
}
