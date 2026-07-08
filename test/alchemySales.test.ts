import { describe, expect, it } from "vitest";
import type { BotConfig } from "../src/config.js";
import {
  buildAlchemySalesUrl,
  normalizeAlchemySale,
  sanitizeAlchemyUrl,
  type AlchemySale,
} from "../src/sources/alchemySales.js";

const contract = "0xeeb036dbbd3039429c430657ed9836568da79d5f";
const config: BotConfig = {
  alchemyApiKey: "secret-key",
  ethRpcUrl: "https://eth-mainnet.g.alchemy.com/v2/secret-key",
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

describe("Alchemy sales normalization", () => {
  it("normalizes Alchemy sales into the bot sale shape", () => {
    const rawSale: AlchemySale = {
      marketplace: "seaport",
      contractAddress: contract,
      tokenId: "420",
      buyerAddress: "0x1111111111111111111111111111111111111111",
      sellerAddress: "0x2222222222222222222222222222222222222222",
      sellerFee: { amount: "400000000000000000", symbol: "ETH", decimals: 18 },
      protocolFee: { amount: "10000000000000000", symbol: "ETH", decimals: 18 },
      royaltyFee: { amount: "10000000000000000", symbol: "ETH", decimals: 18 },
      blockNumber: 123,
      logIndex: 7,
      bundleIndex: 0,
      transactionHash: "0xABCDEF",
    };

    expect(normalizeAlchemySale(rawSale, contract)).toEqual({
      saleId: "0xabcdef:7:0:420",
      txHash: "0xabcdef",
      tokenId: "420",
      buyer: "0x1111111111111111111111111111111111111111",
      seller: "0x2222222222222222222222222222222222222222",
      priceEth: 0.42,
      currency: "ETH",
      marketplace: "seaport",
      blockNumber: 123n,
      logIndex: 7,
      bundleIndex: 0,
    });
  });

  it("builds and masks the Alchemy sales URL", () => {
    const url = buildAlchemySalesUrl(config, {
      fromBlock: 0n,
      toBlock: 123n,
      limit: 25,
      order: "desc",
    });

    expect(url.searchParams.get("contractAddress")).toBe(contract);
    expect(url.searchParams.get("fromBlock")).toBe("0");
    expect(url.searchParams.get("toBlock")).toBe("123");
    expect(url.searchParams.get("limit")).toBe("25");
    expect(sanitizeAlchemyUrl(url)).toBe(
      "https://eth-mainnet.g.alchemy.com/nft/v3/<ALCHEMY_API_KEY>/getNFTSales?contractAddress=0xeeb036dbbd3039429c430657ed9836568da79d5f&order=desc&limit=25&fromBlock=0&toBlock=123",
    );
  });
});
