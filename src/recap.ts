import type { CollectionStats } from "./sources/openseaStats.js";
import type { NormalizedSale, RecapStats } from "./types.js";

export function computeRecapStats(
  sales: NormalizedSale[],
  collectionStats: CollectionStats | null = null,
): RecapStats {
  const highestSale =
    sales.length === 0
      ? null
      : sales.reduce((highest, sale) => (sale.priceEth > highest.priceEth ? sale : highest), sales[0]!);

  return {
    salesCount: sales.length,
    volumeEth: sales.reduce((sum, sale) => sum + sale.priceEth, 0),
    volumeLabel: "ETH volume",
    highestSale,
    floorEth: collectionStats?.floorEth,
    holders: collectionStats?.holders,
  };
}
