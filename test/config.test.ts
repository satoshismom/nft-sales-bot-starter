import { describe, expect, it } from "vitest";
import {
  ConfigError,
  assertLiveLaunchAllowed,
  assertXCredentials,
  loadConfig,
  missingXCredentials,
} from "../src/config.js";

describe("X posting config", () => {
  it("does not require X credentials in dry-run config loading", () => {
    const config = loadConfig({
      DRY_RUN: "true",
      OPENSEA_API_KEY: "opensea-key",
    });

    expect(config.dryRun).toBe(true);
    expect(missingXCredentials(config)).toEqual([
      "X_API_KEY",
      "X_API_SECRET",
      "X_ACCESS_TOKEN",
      "X_ACCESS_SECRET",
    ]);
  });

  it("defaults Alchemy fallback polling to disabled", () => {
    const config = loadConfig({
      ALCHEMY_API_KEY: "alchemy-key",
      ETH_RPC_URL: "https://example.invalid",
    });

    expect(config.enableAlchemyFallback).toBe(false);
  });

  it("defaults public tweet links to disabled", () => {
    const config = loadConfig({
      OPENSEA_API_KEY: "opensea-key",
    });

    expect(config.includeLinks).toBe(false);
  });

  it("allows public tweet links when explicitly enabled", () => {
    const config = loadConfig({
      OPENSEA_API_KEY: "opensea-key",
      INCLUDE_LINKS: "true",
    });

    expect(config.includeLinks).toBe(true);
  });

  it("requires X credentials before live posting", () => {
    const config = loadConfig({
      DRY_RUN: "false",
      START_MODE: "latest",
      BACKFILL_BLOCKS: "0",
    });

    expect(() => assertXCredentials(config)).toThrow(ConfigError);
  });

  it("accepts complete X credentials for live posting", () => {
    const config = loadConfig({
      DRY_RUN: "false",
      START_MODE: "latest",
      BACKFILL_BLOCKS: "0",
      X_API_KEY: "key",
      X_API_SECRET: "secret",
      X_ACCESS_TOKEN: "token",
      X_ACCESS_SECRET: "access-secret",
    });

    expect(() => assertXCredentials(config)).not.toThrow();
  });

  it("refuses live backfill unless override is enabled", () => {
    const config = loadConfig({
      DRY_RUN: "false",
      START_MODE: "backfill",
      BACKFILL_BLOCKS: "7200",
    });

    expect(() => assertLiveLaunchAllowed(config)).toThrow(ConfigError);
  });

  it("allows explicit live backfill override", () => {
    const config = loadConfig({
      DRY_RUN: "false",
      START_MODE: "backfill",
      BACKFILL_BLOCKS: "7200",
      ALLOW_LIVE_BACKFILL: "true",
    });

    expect(() => assertLiveLaunchAllowed(config)).not.toThrow();
  });
});
