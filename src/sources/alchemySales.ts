import { formatUnits } from "viem";
import type { BotConfig } from "../config.js";
import { formatMissingSetupMessage, missingDryRunSetup } from "../config.js";
import type { NormalizedSale } from "../types.js";

type AlchemyFee = {
  amount?: string;
  symbol?: string;
  decimals?: number;
};

export type AlchemySale = {
  marketplace?: string;
  contractAddress: string;
  tokenId: string;
  buyerAddress: string;
  sellerAddress: string;
  sellerFee?: AlchemyFee;
  protocolFee?: AlchemyFee;
  royaltyFee?: AlchemyFee;
  blockNumber: number | string;
  logIndex?: number;
  bundleIndex?: number;
  transactionHash: string;
};

type AlchemySalesResponse = {
  nftSales?: AlchemySale[];
  pageKey?: string;
};

type AlchemyNftApiVersion = "v2" | "v3";

export class DryRunSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DryRunSetupError";
  }
}

export type FetchAlchemySalesOptions = {
  fromBlock?: bigint | number | string;
  toBlock?: bigint | number | string;
  order?: "asc" | "desc";
  limit?: number;
  debug?: boolean;
  debugLog?: (message: string) => void;
  maxPages?: number;
  apiVersion?: AlchemyNftApiVersion;
};

export async function fetchRecentAlchemySales(
  config: BotConfig,
  options: FetchAlchemySalesOptions = {},
): Promise<NormalizedSale[]> {
  const missing = missingDryRunSetup(config);
  if (missing.length > 0) {
    throw new DryRunSetupError(formatMissingSetupMessage(missing));
  }

  const endpoint = buildAlchemySalesUrl(config, options);
  const sales: NormalizedSale[] = [];
  const requestedLimit = options.limit ?? 10;
  const maxPages = options.maxPages ?? 10;
  const debugLog = options.debug ? options.debugLog ?? console.log : undefined;
  let pageKey: string | undefined;
  let page = 0;
  let totalRawSales = 0;
  let totalNormalizedSales = 0;

  do {
    page += 1;
    const url = new URL(endpoint);
    if (pageKey) {
      url.searchParams.set("pageKey", pageKey);
    }

    debugLog?.(`[Alchemy] page ${page} request: ${sanitizeAlchemyUrl(url)}`);

    const response = await fetch(url);
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Alchemy sales request failed (${response.status}): ${body}`);
    }

    const json = (await response.json()) as AlchemySalesResponse;
    const pageSales = json.nftSales ?? [];
    const normalizedPageSales = pageSales
      .map((sale) => normalizeAlchemySale(sale, config.collectionContractAddress))
      .filter((sale): sale is NormalizedSale => sale !== null);

    totalRawSales += pageSales.length;
    totalNormalizedSales += normalizedPageSales.length;

    debugLog?.(`[Alchemy] page ${page} raw sales returned: ${pageSales.length}`);
    debugLog?.(`[Alchemy] page ${page} sales after contract filter: ${normalizedPageSales.length}`);
    debugLog?.(
      `[Alchemy] page ${page} pageKey: ${json.pageKey ? "present, fetching next page if needed" : "none"}`,
    );

    sales.push(...normalizedPageSales);

    pageKey = json.pageKey;
  } while (pageKey && sales.length < requestedLimit && page < maxPages);

  debugLog?.(`[Alchemy] total raw sales returned before normalization: ${totalRawSales}`);
  debugLog?.(`[Alchemy] total sales after contract filter: ${totalNormalizedSales}`);
  debugLog?.(`[Alchemy] pages fetched: ${page}`);
  if (pageKey && page >= maxPages) {
    debugLog?.(`[Alchemy] stopped because maxPages=${maxPages} was reached.`);
  }

  return sales.slice(0, requestedLimit);
}

export function buildAlchemySalesUrl(
  config: BotConfig,
  options: FetchAlchemySalesOptions = {},
): URL {
  const apiVersion = options.apiVersion ?? "v3";
  const endpoint = new URL(
    `https://eth-mainnet.g.alchemy.com/nft/${apiVersion}/${config.alchemyApiKey ?? "MISSING_KEY"}/getNFTSales`,
  );

  endpoint.searchParams.set("contractAddress", config.collectionContractAddress);
  endpoint.searchParams.set("order", options.order ?? "desc");
  endpoint.searchParams.set("limit", String(options.limit ?? 10));

  if (options.fromBlock !== undefined) {
    endpoint.searchParams.set("fromBlock", String(options.fromBlock));
  }

  if (options.toBlock !== undefined) {
    endpoint.searchParams.set("toBlock", String(options.toBlock));
  }

  return endpoint;
}

export function sanitizeAlchemyUrl(url: URL | string): string {
  return String(url).replace(
    /(https:\/\/eth-mainnet\.g\.alchemy\.com\/nft\/v[23]\/)[^/]+(\/getNFTSales)/,
    "$1<ALCHEMY_API_KEY>$2",
  );
}

export function normalizeAlchemySale(
  sale: AlchemySale,
  collectionContractAddress: string,
): NormalizedSale | null {
  if (sale.contractAddress.toLowerCase() !== collectionContractAddress.toLowerCase()) {
    return null;
  }

  const logIndex = sale.logIndex ?? 0;
  const bundleIndex = sale.bundleIndex ?? 0;
  const txHash = sale.transactionHash.toLowerCase();
  const tokenId = String(sale.tokenId);
  const { priceEth, currency } = getSalePrice(sale);

  return {
    saleId: `${txHash}:${logIndex}:${bundleIndex}:${tokenId}`,
    txHash,
    tokenId,
    buyer: sale.buyerAddress,
    seller: sale.sellerAddress,
    priceEth,
    currency,
    marketplace: sale.marketplace,
    blockNumber: BigInt(sale.blockNumber),
    logIndex,
    bundleIndex,
  };
}

function getSalePrice(sale: AlchemySale): { priceEth: number; currency: string } {
  const primaryFee = sale.sellerFee ?? sale.royaltyFee ?? sale.protocolFee;
  const currency = primaryFee?.symbol ?? "ETH";
  const decimals = primaryFee?.decimals ?? 18;
  const fees = [sale.sellerFee, sale.protocolFee, sale.royaltyFee].filter(
    (fee): fee is AlchemyFee => {
      if (!fee?.amount) {
        return false;
      }

      return (fee.symbol ?? currency) === currency && (fee.decimals ?? decimals) === decimals;
    },
  );

  const total = fees.reduce((sum, fee) => sum + BigInt(fee.amount ?? "0"), 0n);
  return {
    priceEth: Number(formatUnits(total, decimals)),
    currency,
  };
}
