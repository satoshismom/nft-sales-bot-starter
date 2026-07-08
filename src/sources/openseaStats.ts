import type { BotConfig } from "../config.js";

export type CollectionStats = {
  floorEth?: number;
  holders?: number;
};

export async function fetchOpenSeaStats(config: BotConfig): Promise<CollectionStats | null> {
  if (!config.openseaApiKey) {
    return null;
  }

  const url = `https://api.opensea.io/api/v2/collections/${config.openseaCollectionSlug}/stats`;
  const response = await fetch(url, {
    headers: {
      "X-API-KEY": config.openseaApiKey,
      accept: "application/json",
    },
  });

  if (!response.ok) {
    return null;
  }

  const json = (await response.json()) as {
    total?: {
      floor_price?: number;
      num_owners?: number;
    };
  };

  return {
    floorEth: json.total?.floor_price,
    holders: json.total?.num_owners,
  };
}
