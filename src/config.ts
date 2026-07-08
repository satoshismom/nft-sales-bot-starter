import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true });

const optionalString = z.preprocess((value) => {
  if (typeof value !== "string") {
    return value;
  }

  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}, z.string().optional());

const optionalNumber = z.preprocess((value) => {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }

  return Number(value);
}, z.number().finite().optional());

const booleanWithDefault = (defaultValue: boolean) =>
  z
    .preprocess((value) => {
      if (value === undefined || value === null || value === "") {
        return defaultValue;
      }

      if (typeof value === "boolean") {
        return value;
      }

      if (typeof value === "string") {
        return ["1", "true", "yes", "y", "on"].includes(value.toLowerCase());
      }

      return Boolean(value);
    }, z.boolean())
    .default(defaultValue);

const envSchema = z.object({
  ALCHEMY_API_KEY: optionalString,
  ETH_RPC_URL: optionalString,
  OPENSEA_API_KEY: optionalString,
  X_API_KEY: optionalString,
  X_API_SECRET: optionalString,
  X_ACCESS_TOKEN: optionalString,
  X_ACCESS_SECRET: optionalString,
  X_BEARER_TOKEN: optionalString,
  COLLECTION_CONTRACT_ADDRESS: optionalString.default(
    "0xeeb036dbbd3039429c430657ed9836568da79d5f",
  ),
  OPENSEA_COLLECTION_SLUG: optionalString.default("cc0mon"),
  CC0MON_API_BASE: optionalString.default("https://api.cc0mon.com"),
  COLLECTION_URL: optionalString.default("https://opensea.io/collection/cc0mon"),
  RECAP_URL: optionalString.default("https://opensea.io/collection/cc0mon"),
  DRY_RUN: booleanWithDefault(true),
  POLL_INTERVAL_SECONDS: optionalNumber.default(60),
  CONFIRMATIONS: optionalNumber.default(12),
  ENABLE_ALCHEMY_FALLBACK: booleanWithDefault(false),
  START_MODE: optionalString.default("latest"),
  BACKFILL_BLOCKS: optionalNumber.default(0),
  DAILY_RECAP_TIME: optionalString.default("23:59"),
  TIMEZONE: optionalString.default("America/New_York"),
  INCLUDE_LINKS: booleanWithDefault(false),
  ALLOW_LIVE_BACKFILL: booleanWithDefault(false),
});

export type BotConfig = {
  alchemyApiKey?: string;
  ethRpcUrl?: string;
  openseaApiKey?: string;
  xApiKey?: string;
  xApiSecret?: string;
  xAccessToken?: string;
  xAccessSecret?: string;
  xBearerToken?: string;
  collectionContractAddress: string;
  openseaCollectionSlug: string;
  cc0monApiBase: string;
  collectionUrl: string;
  recapUrl: string;
  dryRun: boolean;
  pollIntervalSeconds: number;
  confirmations: number;
  enableAlchemyFallback: boolean;
  startMode: string;
  backfillBlocks: number;
  dailyRecapTime: string;
  timezone: string;
  includeLinks: boolean;
  allowLiveBackfill: boolean;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): BotConfig {
  const parsed = envSchema.parse(env);

  return {
    alchemyApiKey: parsed.ALCHEMY_API_KEY,
    ethRpcUrl: parsed.ETH_RPC_URL,
    openseaApiKey: parsed.OPENSEA_API_KEY,
    xApiKey: parsed.X_API_KEY,
    xApiSecret: parsed.X_API_SECRET,
    xAccessToken: parsed.X_ACCESS_TOKEN,
    xAccessSecret: parsed.X_ACCESS_SECRET,
    xBearerToken: parsed.X_BEARER_TOKEN,
    collectionContractAddress: parsed.COLLECTION_CONTRACT_ADDRESS,
    openseaCollectionSlug: parsed.OPENSEA_COLLECTION_SLUG,
    cc0monApiBase: parsed.CC0MON_API_BASE.replace(/\/+$/, ""),
    collectionUrl: parsed.COLLECTION_URL,
    recapUrl: parsed.RECAP_URL,
    dryRun: parsed.DRY_RUN,
    pollIntervalSeconds: parsed.POLL_INTERVAL_SECONDS,
    confirmations: parsed.CONFIRMATIONS,
    enableAlchemyFallback: parsed.ENABLE_ALCHEMY_FALLBACK,
    startMode: parsed.START_MODE,
    backfillBlocks: parsed.BACKFILL_BLOCKS,
    dailyRecapTime: parsed.DAILY_RECAP_TIME,
    timezone: parsed.TIMEZONE,
    includeLinks: parsed.INCLUDE_LINKS,
    allowLiveBackfill: parsed.ALLOW_LIVE_BACKFILL,
  };
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export function missingDryRunSetup(config: BotConfig): string[] {
  const missing: string[] = [];

  if (!config.alchemyApiKey) {
    missing.push("ALCHEMY_API_KEY");
  }

  if (!config.ethRpcUrl) {
    missing.push("ETH_RPC_URL");
  }

  return missing;
}

export function hasOpenSeaSalesSource(config: BotConfig): boolean {
  return Boolean(config.openseaApiKey);
}

export function hasAlchemySalesSource(config: BotConfig): boolean {
  return Boolean(config.alchemyApiKey && config.ethRpcUrl);
}

export function hasEnabledAlchemyFallback(config: BotConfig): boolean {
  return config.enableAlchemyFallback && hasAlchemySalesSource(config);
}

export function missingSalesSourceSetup(config: BotConfig): boolean {
  return !hasOpenSeaSalesSource(config) && !hasEnabledAlchemyFallback(config);
}

export function missingXCredentials(config: BotConfig): string[] {
  const missing: string[] = [];

  if (!config.xApiKey) {
    missing.push("X_API_KEY");
  }

  if (!config.xApiSecret) {
    missing.push("X_API_SECRET");
  }

  if (!config.xAccessToken) {
    missing.push("X_ACCESS_TOKEN");
  }

  if (!config.xAccessSecret) {
    missing.push("X_ACCESS_SECRET");
  }

  return missing;
}

export function assertXCredentials(config: BotConfig): void {
  const missing = missingXCredentials(config);
  if (missing.length === 0) {
    return;
  }

  throw new ConfigError(
    [
      "X posting is disabled because live X credentials are missing.",
      `Missing: ${missing.join(", ")}`,
      "Keep DRY_RUN=true until these are configured.",
    ].join("\n"),
  );
}

export function assertLiveLaunchAllowed(config: BotConfig): void {
  if (config.dryRun || config.allowLiveBackfill) {
    return;
  }

  const unsafeStartMode = config.startMode.toLowerCase() !== "latest";
  const unsafeBackfill = config.backfillBlocks !== 0;

  if (!unsafeStartMode && !unsafeBackfill) {
    return;
  }

  throw new ConfigError(
    [
      "Refusing live posting with backfill settings.",
      "Set START_MODE=latest and BACKFILL_BLOCKS=0 before DRY_RUN=false.",
      "For an intentional live backfill, set ALLOW_LIVE_BACKFILL=true.",
    ].join("\n"),
  );
}

export function formatMissingSetupMessage(missing: string[]): string {
  return [
    "Phase 1 dry-run setup needed.",
    `Missing: ${missing.join(", ")}`,
    "",
    "What to do:",
    "1. Copy .env.example to .env",
    "2. Add your Alchemy Ethereum Mainnet API key",
    "3. Add your Ethereum RPC URL, usually https://eth-mainnet.g.alchemy.com/v2/YOUR_KEY",
    "",
    "No X account or X API credentials are needed for Phase 1.",
  ].join("\n");
}

export function formatMissingSalesSourceMessage(): string {
  return [
    "Phase 1 dry-run setup needed.",
    "No usable sales source is configured.",
    "",
    "Recommended for CC0mon:",
    "1. Copy .env.example to .env",
    "2. Add OPENSEA_API_KEY",
    "",
    "Alchemy is still supported as a secondary source if ENABLE_ALCHEMY_FALLBACK=true and both ALCHEMY_API_KEY and ETH_RPC_URL are set.",
    "No X account or X API credentials are needed for Phase 1.",
  ].join("\n");
}
