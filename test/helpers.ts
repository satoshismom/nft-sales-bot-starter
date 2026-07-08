import type { NormalizedSale } from "../src/types.js";

export function sale(overrides: Partial<NormalizedSale> = {}): NormalizedSale {
  const tokenId = overrides.tokenId ?? "123";
  const txHash = overrides.txHash ?? "0xabc";
  const logIndex = overrides.logIndex ?? 1;
  const bundleIndex = overrides.bundleIndex ?? 0;

  return {
    saleId: overrides.saleId ?? `${txHash}:${logIndex}:${bundleIndex}:${tokenId}`,
    txHash,
    tokenId,
    buyer: overrides.buyer ?? "0x1111111111111111111111111111111111111111",
    seller: overrides.seller ?? "0x2222222222222222222222222222222222222222",
    priceEth: overrides.priceEth ?? 0.42,
    currency: overrides.currency ?? "ETH",
    marketplace: overrides.marketplace,
    blockNumber: overrides.blockNumber ?? 1n,
    logIndex,
    bundleIndex,
  };
}
