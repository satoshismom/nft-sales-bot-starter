import { describe, expect, it } from "vitest";
import type { BotConfig } from "../src/config.js";
import {
  buildOpenSeaEventsUrl,
  normalizeOpenSeaSaleEvent,
  type OpenSeaSaleEvent,
} from "../src/sources/openSeaEvents.js";

const contract = "0xeeb036dbbd3039429c430657ed9836568da79d5f";
const config: BotConfig = {
  openseaApiKey: "opensea-secret",
  collectionContractAddress: contract,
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

describe("OpenSea event normalization", () => {
  it("normalizes a collection sale event into the bot sale shape", () => {
    const event: OpenSeaSaleEvent = {
      event_type: "sale",
      event_timestamp: 1780769000,
      transaction: "0xABCDEF",
      order_hash: "0xORDER",
      payment: {
        quantity: "420000000000000000",
        decimals: 18,
        symbol: "ETH",
      },
      seller: "0x2222222222222222222222222222222222222222",
      buyer: "0x1111111111111111111111111111111111111111",
      nft: {
        identifier: "4935",
        contract,
      },
      block_number: 25260000,
      log_index: 12,
    };

    expect(normalizeOpenSeaSaleEvent(event, contract)).toEqual({
      sale: {
        saleId: "opensea:0xabcdef:4935",
        txHash: "0xabcdef",
        tokenId: "4935",
        buyer: "0x1111111111111111111111111111111111111111",
        seller: "0x2222222222222222222222222222222222222222",
        priceEth: 0.42,
        currency: "ETH",
        marketplace: "opensea",
        blockNumber: 25260000n,
        eventTimestamp: 1780769000,
        logIndex: 12,
        bundleIndex: 0,
      },
    });
  });

  it("falls back to order/timestamp fields when transaction and block are unavailable", () => {
    const event: OpenSeaSaleEvent = {
      event_type: "sale",
      event_timestamp: 1780769000,
      order_hash: "0xORDER",
      payment: {
        quantity: "1000000000000000000",
        decimals: 18,
        symbol: "WETH",
      },
      seller: "0x2222222222222222222222222222222222222222",
      buyer: "0x1111111111111111111111111111111111111111",
      nft: {
        identifier: "1001",
      },
    };
    const result = normalizeOpenSeaSaleEvent(event, contract, 2, 4);

    expect(result.sale?.saleId).toBe("opensea:0xorder:1001");
    expect(result.sale?.txHash).toBe("opensea:0xorder:2:4:1001");
    expect(result.sale?.blockNumber).toBeUndefined();
    expect(result.sale?.eventTimestamp).toBe(1780769000);
    expect(result.sale?.logIndex).toBe(4);
    expect(result.sale?.currency).toBe("WETH");
  });

  it("does not treat OpenSea event timestamps as Ethereum block numbers", () => {
    const result = normalizeOpenSeaSaleEvent(
      {
        event_type: "sale",
        event_timestamp: 1780769000,
        transaction: "0xABCDEF",
        payment: {
          quantity: "500000000000000000",
          decimals: 18,
          symbol: "ETH",
        },
        seller: "0x2222222222222222222222222222222222222222",
        buyer: "0x1111111111111111111111111111111111111111",
        nft: {
          identifier: "2320",
          contract,
        },
      },
      contract,
    );

    expect(result.sale?.blockNumber).toBeUndefined();
    expect(result.sale?.eventTimestamp).toBe(1780769000);
  });

  it("returns useful skip reasons for unusable events", () => {
    expect(normalizeOpenSeaSaleEvent({ event_type: "transfer" }, contract)).toEqual({
      skippedReason: "event_type is transfer, not sale",
    });

    expect(
      normalizeOpenSeaSaleEvent(
        {
          event_type: "sale",
          nft: { identifier: "1", contract: "0x0000000000000000000000000000000000000000" },
        },
        contract,
      ),
    ).toEqual({
      skippedReason: "contract mismatch (0x0000000000000000000000000000000000000000)",
    });
  });

  it("builds the collection events URL without including the API key", () => {
    const url = buildOpenSeaEventsUrl(config, {
      eventType: "sale",
      limit: 25,
      after: 1000,
      before: 2000,
    });

    expect(url.toString()).toBe(
      "https://api.opensea.io/api/v2/events/collection/cc0mon?event_type=sale&limit=25&after=1000&before=2000",
    );
  });
});
