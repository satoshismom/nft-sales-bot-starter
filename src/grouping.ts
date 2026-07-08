import type { NormalizedSale, PostCandidate, PostedStore, SweepPost } from "./types.js";

export function groupSalesIntoPosts(sales: NormalizedSale[]): PostCandidate[] {
  const byTransaction = new Map<string, NormalizedSale[]>();

  for (const sale of sortSales(sales)) {
    const txHash = sale.txHash.toLowerCase();
    const existing = byTransaction.get(txHash) ?? [];
    existing.push(sale);
    byTransaction.set(txHash, existing);
  }

  const candidates: PostCandidate[] = [];

  for (const [txHash, txSales] of byTransaction) {
    if (isSweep(txSales)) {
      candidates.push(toSweepPost(txHash, txSales));
    } else {
      candidates.push(...txSales.map((sale) => ({ kind: "single" as const, sale })));
    }
  }

  return candidates;
}

export function filterUnpostedCandidates(
  candidates: PostCandidate[],
  posted: PostedStore,
): PostCandidate[] {
  const postedSaleIds = new Set(posted.saleIds);
  const postedSweeps = new Set(posted.sweepTxHashes.map((tx) => tx.toLowerCase()));

  return candidates.filter((candidate) => {
    if (candidate.kind === "sweep") {
      return !postedSweeps.has(candidate.txHash.toLowerCase());
    }

    return (
      !postedSaleIds.has(candidate.sale.saleId) &&
      !postedSweeps.has(candidate.sale.txHash.toLowerCase())
    );
  });
}

export function markCandidatesPosted(posted: PostedStore, candidates: PostCandidate[]): PostedStore {
  const saleIds = new Set(posted.saleIds);
  const sweepTxHashes = new Set(posted.sweepTxHashes.map((tx) => tx.toLowerCase()));

  for (const candidate of candidates) {
    addCandidateToPosted(candidate, saleIds, sweepTxHashes);
  }

  return {
    saleIds: [...saleIds],
    sweepTxHashes: [...sweepTxHashes],
  };
}

export function markCandidatePosted(posted: PostedStore, candidate: PostCandidate): PostedStore {
  const saleIds = new Set(posted.saleIds);
  const sweepTxHashes = new Set(posted.sweepTxHashes.map((tx) => tx.toLowerCase()));

  addCandidateToPosted(candidate, saleIds, sweepTxHashes);

  return {
    saleIds: [...saleIds],
    sweepTxHashes: [...sweepTxHashes],
  };
}

function addCandidateToPosted(
  candidate: PostCandidate,
  saleIds: Set<string>,
  sweepTxHashes: Set<string>,
): void {
  if (candidate.kind === "sweep") {
    sweepTxHashes.add(candidate.txHash.toLowerCase());
    return;
  }

  saleIds.add(candidate.sale.saleId);
}

function isSweep(sales: NormalizedSale[]): boolean {
  if (sales.length < 2) {
    return false;
  }

  const buyer = sales[0]?.buyer.toLowerCase();
  return Boolean(buyer) && sales.every((sale) => sale.buyer.toLowerCase() === buyer);
}

function toSweepPost(txHash: string, sales: NormalizedSale[]): SweepPost {
  const currency = sales[0]?.currency ?? "ETH";

  return {
    kind: "sweep",
    txHash,
    buyer: sales[0]?.buyer ?? "",
    sales,
    totalPriceEth: sales.reduce((sum, sale) => sum + sale.priceEth, 0),
    currency,
  };
}

function sortSales(sales: NormalizedSale[]): NormalizedSale[] {
  return [...sales].sort((a, b) => {
    if (a.blockNumber !== undefined && b.blockNumber !== undefined && a.blockNumber !== b.blockNumber) {
      return a.blockNumber < b.blockNumber ? -1 : 1;
    }

    const aTime = a.eventTimestamp ?? 0;
    const bTime = b.eventTimestamp ?? 0;
    if (aTime !== bTime) {
      return aTime - bTime;
    }

    if (a.logIndex !== b.logIndex) {
      return a.logIndex - b.logIndex;
    }

    return a.bundleIndex - b.bundleIndex;
  });
}
