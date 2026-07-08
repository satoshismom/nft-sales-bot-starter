import { writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import type { BotConfig } from "./config.js";
import { ensureTmpDir } from "./store.js";

export type Cc0monMetadataAttribute = {
  trait_type?: string;
  value?: unknown;
};

export type Cc0monMetadata = {
  tokenId?: number | string;
  name?: unknown;
  attributes?: Cc0monMetadataAttribute[];
};

export type Cc0monNameResolver = {
  displayName(tokenId: string): Promise<string>;
};

export type Cc0monNameResolverOptions = {
  fetchMetadata?: typeof fetchCc0monMetadata;
};

export function cc0monMetadataUrl(tokenId: string, config: BotConfig): string {
  return `${config.cc0monApiBase}/cc0mon/${encodeURIComponent(tokenId)}`;
}

export function cc0monImageUrl(tokenId: string, config: BotConfig, size = 1000): string {
  return `${config.cc0monApiBase}/cc0mon/${encodeURIComponent(tokenId)}/image.png?size=${size}`;
}

export function fallbackCc0monLabel(tokenId: string): string {
  return `CC0mon #${tokenId}`;
}

export function createCc0monNameResolver(
  config: BotConfig,
  options: Cc0monNameResolverOptions = {},
): Cc0monNameResolver {
  const fetchMetadata = options.fetchMetadata ?? fetchCc0monMetadata;
  const cache = new Map<string, string>();

  return {
    async displayName(tokenId: string): Promise<string> {
      const cacheKey = tokenId.trim();
      const cached = cache.get(cacheKey);
      if (cached) {
        return cached;
      }

      const fallback = fallbackCc0monLabel(tokenId);

      try {
        const metadata = await fetchMetadata(tokenId, config);
        const speciesName = metadata ? extractCc0monSpeciesName(metadata) : null;
        const label = speciesName ?? fallback;
        cache.set(cacheKey, label);
        return label;
      } catch {
        cache.set(cacheKey, fallback);
        return fallback;
      }
    },
  };
}

export async function fetchCc0monMetadata(
  tokenId: string,
  config: BotConfig,
): Promise<Cc0monMetadata | null> {
  const response = await fetch(cc0monMetadataUrl(tokenId, config), {
    headers: {
      accept: "application/json",
    },
  });

  if (!response.ok) {
    return null;
  }

  return (await response.json()) as Cc0monMetadata;
}

export function extractCc0monSpeciesName(metadata: Cc0monMetadata): string | null {
  const directName = cleanName(metadata.name);
  if (directName) {
    return directName;
  }

  const attributeName = metadata.attributes?.find(
    (attribute) => attribute.trait_type?.toLowerCase() === "name",
  );

  return cleanName(attributeName?.value) ?? null;
}

export async function downloadCc0monImage(
  tokenId: string,
  config: BotConfig,
  size = 1000,
): Promise<string> {
  const tmpDir = await ensureTmpDir();
  const safeTokenId = tokenId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const imagePath = path.join(tmpDir, `cc0mon-${safeTokenId}-${size}.png`);

  if (existsSync(imagePath)) {
    return imagePath;
  }

  const response = await fetch(cc0monImageUrl(tokenId, config, size));
  if (!response.ok) {
    throw new Error(`Failed to download CC0mon #${tokenId} image (${response.status})`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  await writeFile(imagePath, buffer);

  return imagePath;
}

function cleanName(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
