import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { formatStartupLog } from "../src/startupLog.js";

describe("startup logging", () => {
  it("uses a 60 second default poll interval", () => {
    const config = loadConfig({
      OPENSEA_API_KEY: "opensea-key",
    });

    expect(config.pollIntervalSeconds).toBe(60);
  });

  it("prints deployment-critical startup settings", () => {
    const config = loadConfig({
      OPENSEA_API_KEY: "opensea-key",
      ALCHEMY_API_KEY: "alchemy-key",
      ETH_RPC_URL: "https://example.invalid",
      ENABLE_ALCHEMY_FALLBACK: "true",
      DRY_RUN: "false",
      POLL_INTERVAL_SECONDS: "60",
      START_MODE: "latest",
      BACKFILL_BLOCKS: "0",
    });
    const log = formatStartupLog(config);

    expect(log).toContain("bot mode: live");
    expect(log).toContain("poll interval: 60 seconds");
    expect(log).toContain("OpenSea primary source enabled: yes");
    expect(log).toContain("Alchemy fallback enabled: yes");
    expect(log).toContain("source order: OpenSea primary -> Alchemy optional fallback/debug");
    expect(log).toContain("start mode: latest");
    expect(log).toContain("X posting enabled: yes");
    expect(log).toContain("data directory:");
    expect(log).toContain("posted store:");
  });
});
