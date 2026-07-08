export type NormalizedSale = {
  saleId: string;
  txHash: string;
  tokenId: string;
  buyer: string;
  seller: string;
  priceEth: number;
  currency: string;
  marketplace?: string;
  blockNumber?: bigint;
  eventTimestamp?: number;
  logIndex: number;
  bundleIndex: number;
};

export type SingleSalePost = {
  kind: "single";
  sale: NormalizedSale;
};

export type SweepPost = {
  kind: "sweep";
  txHash: string;
  buyer: string;
  sales: NormalizedSale[];
  totalPriceEth: number;
  currency: string;
};

export type PostCandidate = SingleSalePost | SweepPost;

export type PostedStore = {
  saleIds: string[];
  sweepTxHashes: string[];
};

export type StateStore = {
  lastProcessedBlock: string | null;
  lastRunAt: string | null;
  lastRecapDate: string | null;
  openSeaLastCheckedTimestamp: number | null;
  openSeaStartupTimestamp: number | null;
};

export type EnsCacheEntry = {
  name: string | null;
  resolvedAt: string;
};

export type EnsCache = Record<string, EnsCacheEntry>;

export type RecapStats = {
  salesCount: number;
  volumeEth: number;
  volumeLabel: "ETH volume";
  highestSale: NormalizedSale | null;
  floorEth?: number;
  holders?: number;
};
