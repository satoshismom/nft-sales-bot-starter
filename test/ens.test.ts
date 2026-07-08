import { describe, expect, it } from "vitest";
import { resolveAddressDisplay, truncateWallet } from "../src/ens.js";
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

describe("ENS helpers", () => {
  it("truncates wallets in the sales bot style", () => {
    expect(truncateWallet("0x1234567890abcdef1234567890abcdef12345678")).toBe(
      "0x1234...5678",
    );
  });

  it("falls back to a truncated wallet when RPC is missing", async () => {
    const display = await resolveAddressDisplay(
      "0x1234567890abcdef1234567890abcdef12345678",
      baseConfig,
      {},
      null,
    );

    expect(display).toBe("0x1234...5678");
  });
});
