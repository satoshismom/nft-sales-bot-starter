import { createPublicClient, http, isAddress, type Address } from "viem";
import { mainnet } from "viem/chains";
import type { BotConfig } from "./config.js";
import type { EnsCache } from "./types.js";

const ENS_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function truncateWallet(address: string): string {
  if (!address.startsWith("0x") || address.length < 12) {
    return address;
  }

  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function createEnsResolver(config: BotConfig, cache: EnsCache) {
  const client = config.ethRpcUrl
    ? createPublicClient({
        chain: mainnet,
        transport: http(config.ethRpcUrl),
      })
    : null;

  return {
    async displayName(address: string): Promise<string> {
      return resolveAddressDisplay(address, config, cache, client);
    },
  };
}

export async function resolveAddressDisplay(
  address: string,
  config: BotConfig,
  cache: EnsCache,
  client = config.ethRpcUrl
    ? createPublicClient({
        chain: mainnet,
        transport: http(config.ethRpcUrl),
      })
    : null,
): Promise<string> {
  if (!isAddress(address)) {
    return address;
  }

  const cacheKey = address.toLowerCase();
  const cached = cache[cacheKey];

  if (cached && Date.now() - Date.parse(cached.resolvedAt) < ENS_CACHE_TTL_MS) {
    return cached.name ?? truncateWallet(address);
  }

  if (!client) {
    return truncateWallet(address);
  }

  try {
    const name = await client.getEnsName({ address: address as Address });
    cache[cacheKey] = {
      name,
      resolvedAt: new Date().toISOString(),
    };

    return name ?? truncateWallet(address);
  } catch {
    return truncateWallet(address);
  }
}
