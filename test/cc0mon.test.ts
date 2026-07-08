import { describe, expect, it } from "vitest";
import type { BotConfig } from "../src/config.js";
import {
  createCc0monNameResolver,
  extractCc0monSpeciesName,
  fallbackCc0monLabel,
} from "../src/cc0mon.js";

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
  includeLinks: true,
  allowLiveBackfill: false,
};

describe("CC0mon species metadata", () => {
  it("uses the API name field exactly", () => {
    expect(extractCc0monSpeciesName({ name: "Slowlava #199" })).toBe("Slowlava #199");
  });

  it("falls back to the Name attribute when the direct name is missing", () => {
    expect(
      extractCc0monSpeciesName({
        attributes: [
          { trait_type: "Energy", value: "Fire" },
          { trait_type: "Name", value: "Slowlava #199" },
        ],
      }),
    ).toBe("Slowlava #199");
  });

  it("falls back to CC0mon #tokenId when metadata lookup fails", async () => {
    const resolver = createCc0monNameResolver(baseConfig, {
      fetchMetadata: async () => {
        throw new Error("metadata unavailable");
      },
    });

    await expect(resolver.displayName("4110")).resolves.toBe("CC0mon #4110");
    expect(fallbackCc0monLabel("4110")).toBe("CC0mon #4110");
  });
});
