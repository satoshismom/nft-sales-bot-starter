import { formatUnits } from "viem";
import type { BotConfig } from "../config.js";
import type { NormalizedSale } from "../types.js";

type OpenSeaPayment = {
  quantity?: string;
  decimals?: number;
  symbol?: string;
  token_address?: string;
};

type OpenSeaNft = {
  identifier?: string;
  contract?: string | { address?: string };
  contract_address?: string;
  collection?: string;
};

export type OpenSeaSaleEvent = {
  event_type?: string;
  event_timestamp?: number | string;
  closing_date?: number | string;
  transaction?: string;
  transaction_hash?: string;
  order_hash?: string;
  payment?: OpenSeaPayment;
  seller?: string;
  buyer?: string;
  maker?: string;
  taker?: string;
  nft?: OpenSeaNft;
  asset?: OpenSeaNft;
  quantity?: number | string;
  block_number?: number | string;
  blockNumber?: number | string;
  log_index?: number;
  logIndex?: number;
  bundle_index?: number;
  bundleIndex?: number;
};

type OpenSeaEventsResponse = {
  asset_events?: OpenSeaSaleEvent[];
  next?: string | null;
};

type NormalizeResult =
  | {
      sale: NormalizedSale;
      skippedReason?: never;
    }
  | {
      sale?: never;
      skippedReason: string;
    };

export type FetchOpenSeaSalesOptions = {
  limit?: number;
  eventType?: "sale";
  after?: number;
  before?: number;
  debug?: boolean;
  debugLog?: (message: string) => void;
  maxPages?: number;
};

export type FetchOpenSeaSalesDetailedResult = {
  sales: NormalizedSale[];
  rawEventCount: number;
  normalizedSaleCount: number;
  skippedEvents: Record<string, number>;
  pagesFetched: number;
  nextCursor?: string;
};

export async function fetchOpenSeaSales(
  config: BotConfig,
  options: FetchOpenSeaSalesOptions = {},
): Promise<NormalizedSale[]> {
  const result = await fetchOpenSeaSalesDetailed(config, options);
  return result.sales;
}

export async function fetchOpenSeaSalesDetailed(
  config: BotConfig,
  options: FetchOpenSeaSalesOptions = {},
): Promise<FetchOpenSeaSalesDetailedResult> {
  if (!config.openseaApiKey) {
    return {
      sales: [],
      rawEventCount: 0,
      normalizedSaleCount: 0,
      skippedEvents: {},
      pagesFetched: 0,
    };
  }

  const requestedLimit = options.limit ?? 25;
  const maxPages = options.maxPages ?? 5;
  const eventType = options.eventType ?? "sale";
  const debugLog = options.debug ? options.debugLog ?? console.log : undefined;
  const endpoint = buildOpenSeaEventsUrl(config, {
    eventType,
    limit: requestedLimit,
    after: options.after,
    before: options.before,
  });
  const sales: NormalizedSale[] = [];
  const skipCounts = new Map<string, number>();
  let cursor: string | undefined;
  let page = 0;
  let totalRawEvents = 0;
  let totalNormalizedSales = 0;

  do {
    page += 1;
    const url = new URL(endpoint);

    if (cursor) {
      url.searchParams.set("next", cursor);
    }

    debugLog?.(`[OpenSea] page ${page} request: ${url.toString()}`);
    debugLog?.(`[OpenSea] page ${page} event_type requested: ${eventType}`);
    debugLog?.(
      `[OpenSea] page ${page} timestamp window: after=${options.after ?? "not set"}, before=${
        options.before ?? "not set"
      }`,
    );

    const response = await fetch(url, {
      headers: {
        accept: "application/json",
        "x-api-key": config.openseaApiKey,
      },
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`OpenSea events request failed (${response.status}): ${body}`);
    }

    const json = (await response.json()) as OpenSeaEventsResponse;
    const events = json.asset_events ?? [];
    let pageNormalizedSales = 0;
    totalRawEvents += events.length;

    debugLog?.(`[OpenSea] page ${page} raw event count: ${events.length}`);

    events.forEach((event, index) => {
      const result = normalizeOpenSeaSaleEvent(
        event,
        config.collectionContractAddress,
        page,
        index,
      );

      if (result.sale) {
        pageNormalizedSales += 1;
        totalNormalizedSales += 1;
        sales.push(result.sale);
        return;
      }

      const count = skipCounts.get(result.skippedReason) ?? 0;
      skipCounts.set(result.skippedReason, count + 1);
      debugLog?.(`[OpenSea] page ${page} skipped event ${index + 1}: ${result.skippedReason}`);
    });

    debugLog?.(`[OpenSea] page ${page} normalized sale count: ${pageNormalizedSales}`);
    debugLog?.(
      `[OpenSea] page ${page} next cursor: ${json.next ? "present, fetching next page if needed" : "none"}`,
    );

    cursor = json.next ?? undefined;
  } while (cursor && sales.length < requestedLimit && page < maxPages);

  debugLog?.(`[OpenSea] total raw event count: ${totalRawEvents}`);
  debugLog?.(`[OpenSea] total normalized sale count: ${totalNormalizedSales}`);
  debugLog?.(`[OpenSea] pages fetched: ${page}`);
  debugLog?.(`[OpenSea] skipped events: ${formatSkipCounts(skipCounts)}`);

  if (cursor && page >= maxPages) {
    debugLog?.(`[OpenSea] stopped because maxPages=${maxPages} was reached.`);
  }

  return {
    sales: sales.slice(0, requestedLimit),
    rawEventCount: totalRawEvents,
    normalizedSaleCount: totalNormalizedSales,
    skippedEvents: Object.fromEntries(skipCounts.entries()),
    pagesFetched: page,
    nextCursor: cursor,
  };
}

export function buildOpenSeaEventsUrl(
  config: BotConfig,
  options: { eventType?: "sale"; limit?: number; after?: number; before?: number } = {},
): URL {
  const endpoint = new URL(
    `https://api.opensea.io/api/v2/events/collection/${encodeURIComponent(
      config.openseaCollectionSlug,
    )}`,
  );

  endpoint.searchParams.set("event_type", options.eventType ?? "sale");
  endpoint.searchParams.set("limit", String(Math.min(Math.max(options.limit ?? 25, 1), 200)));

  if (options.after !== undefined) {
    endpoint.searchParams.set("after", String(options.after));
  }

  if (options.before !== undefined) {
    endpoint.searchParams.set("before", String(options.before));
  }

  return endpoint;
}

export function normalizeOpenSeaSaleEvent(
  event: OpenSeaSaleEvent,
  collectionContractAddress: string,
  page = 1,
  index = 0,
): NormalizeResult {
  if (event.event_type !== "sale") {
    return { skippedReason: `event_type is ${event.event_type ?? "missing"}, not sale` };
  }

  const nft = event.nft ?? event.asset;
  const tokenId = cleanString(nft?.identifier);
  if (!tokenId) {
    return { skippedReason: "missing nft identifier/tokenId" };
  }

  const eventContract = normalizeAddress(readContractAddress(nft));
  if (eventContract && eventContract !== collectionContractAddress.toLowerCase()) {
    return { skippedReason: `contract mismatch (${eventContract})` };
  }

  const buyer = normalizeAddress(event.buyer ?? event.taker);
  if (!buyer) {
    return { skippedReason: "missing buyer/taker address" };
  }

  const seller = normalizeAddress(event.seller ?? event.maker);
  if (!seller) {
    return { skippedReason: "missing seller/maker address" };
  }

  const payment = event.payment;
  if (!payment?.quantity) {
    return { skippedReason: "missing payment quantity" };
  }

  const price = parsePayment(payment);
  if (!price) {
    return { skippedReason: "invalid payment quantity" };
  }

  const logIndex = event.log_index ?? event.logIndex ?? index;
  const bundleIndex = event.bundle_index ?? event.bundleIndex ?? 0;
  const txHash = normalizeTransactionId(event.transaction ?? event.transaction_hash);
  const orderHash = cleanString(event.order_hash)?.toLowerCase();
  const eventTimestamp = readEventTimestamp(event);
  const timestamp = eventTimestamp ?? 0;
  const syntheticTxId = `opensea:${orderHash ?? timestamp}:${page}:${index}:${tokenId}`;
  const normalizedTxHash = txHash ?? syntheticTxId;
  const saleIdBase = txHash ?? orderHash ?? `${timestamp}:${page}:${index}`;
  const blockNumber = readBlockNumber(event);

  return {
    sale: {
      saleId: `opensea:${saleIdBase}:${tokenId}`,
      txHash: normalizedTxHash,
      tokenId,
      buyer,
      seller,
      priceEth: price.priceEth,
      currency: price.currency,
      marketplace: "opensea",
      blockNumber,
      eventTimestamp,
      logIndex,
      bundleIndex,
    },
  };
}

function parsePayment(payment: OpenSeaPayment): { priceEth: number; currency: string } | null {
  try {
    const decimals = payment.decimals ?? 18;
    const currency = payment.symbol ?? "ETH";
    return {
      priceEth: Number(formatUnits(BigInt(payment.quantity ?? "0"), decimals)),
      currency,
    };
  } catch {
    return null;
  }
}

function readContractAddress(nft: OpenSeaNft | undefined): string | undefined {
  if (!nft) {
    return undefined;
  }

  if (typeof nft.contract === "string") {
    return nft.contract;
  }

  return nft.contract?.address ?? nft.contract_address;
}

function readBlockNumber(event: OpenSeaSaleEvent): bigint | undefined {
  const blockNumber = event.block_number ?? event.blockNumber;
  if (blockNumber !== undefined && blockNumber !== null && String(blockNumber).length > 0) {
    return BigInt(blockNumber);
  }

  return undefined;
}

function readEventTimestamp(event: OpenSeaSaleEvent): number | undefined {
  const value = event.event_timestamp ?? event.closing_date;
  if (value === undefined || value === null || String(value).length === 0) {
    return undefined;
  }

  const timestamp = Math.floor(Number(value));
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

function normalizeAddress(value: unknown): string | undefined {
  const address = cleanString(value);
  if (!address?.startsWith("0x")) {
    return undefined;
  }

  return address.toLowerCase();
}

function normalizeTransactionId(value: unknown): string | undefined {
  const transactionId = cleanString(value);
  if (!transactionId) {
    return undefined;
  }

  return transactionId.toLowerCase();
}

function cleanString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function formatSkipCounts(skipCounts: Map<string, number>): string {
  if (skipCounts.size === 0) {
    return "none";
  }

  return [...skipCounts.entries()].map(([reason, count]) => `${reason}=${count}`).join("; ");
}
