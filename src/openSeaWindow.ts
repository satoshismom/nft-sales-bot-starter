import type { BotConfig } from "./config.js";
import type { StateStore } from "./types.js";

const APPROX_SECONDS_PER_ETH_BLOCK = 12;
export const OPENSEA_LATEST_OVERLAP_SECONDS = 120;

export type OpenSeaEventWindow = {
  mode: "latest" | "backfill";
  after?: number;
  before?: number;
  backfillBlocks: number;
  approxSeconds?: number;
  overlapSeconds?: number;
  startupTimestamp?: number;
  previousLastCheckedTimestamp?: number | null;
  nextLastCheckedTimestamp?: number;
  shouldAdvanceState: boolean;
  initializedFromStartup?: boolean;
};

export type ResolveOpenSeaEventWindowOptions = {
  state?: StateStore;
  nowSeconds?: number;
  overlapSeconds?: number;
};

export function resolveOpenSeaEventWindow(
  config: BotConfig,
  optionsOrNowSeconds: ResolveOpenSeaEventWindowOptions | number = {},
): OpenSeaEventWindow {
  const options =
    typeof optionsOrNowSeconds === "number"
      ? { nowSeconds: optionsOrNowSeconds }
      : optionsOrNowSeconds;
  const nowSeconds = Math.floor(options.nowSeconds ?? Date.now() / 1000);
  const backfillBlocks = Math.max(0, Math.floor(config.backfillBlocks));
  const startMode = config.startMode.toLowerCase();

  if (startMode === "latest" && backfillBlocks === 0) {
    const overlapSeconds = Math.max(
      0,
      Math.floor(options.overlapSeconds ?? OPENSEA_LATEST_OVERLAP_SECONDS),
    );
    const previousLastCheckedTimestamp = options.state?.openSeaLastCheckedTimestamp ?? null;
    const startupTimestamp =
      options.state?.openSeaStartupTimestamp ?? previousLastCheckedTimestamp ?? nowSeconds;
    const after =
      previousLastCheckedTimestamp === null
        ? startupTimestamp
        : Math.max(startupTimestamp, previousLastCheckedTimestamp - overlapSeconds);

    return {
      mode: "latest",
      after: Math.min(after, nowSeconds),
      before: nowSeconds,
      backfillBlocks,
      overlapSeconds,
      startupTimestamp,
      previousLastCheckedTimestamp,
      nextLastCheckedTimestamp: nowSeconds,
      shouldAdvanceState: true,
      initializedFromStartup: previousLastCheckedTimestamp === null,
    };
  }

  const approxSeconds =
    backfillBlocks > 0 ? backfillBlocks * APPROX_SECONDS_PER_ETH_BLOCK : 24 * 60 * 60;

  return {
    mode: "backfill",
    after: nowSeconds - approxSeconds,
    before: nowSeconds,
    backfillBlocks,
    approxSeconds,
    shouldAdvanceState: false,
  };
}

export function formatOpenSeaWindowDebug(window: OpenSeaEventWindow): string {
  const lines = [
    "OpenSea event window:",
    `  START_MODE behavior: ${window.mode}`,
    `  BACKFILL_BLOCKS: ${window.backfillBlocks}`,
  ];

  if (window.approxSeconds !== undefined) {
    lines.push(`  approximate lookback seconds: ${window.approxSeconds}`);
  }

  if (window.startupTimestamp !== undefined) {
    lines.push(`  startup timestamp: ${formatTimestamp(window.startupTimestamp)}`);
  }

  if (window.previousLastCheckedTimestamp !== undefined) {
    lines.push(
      `  previous OpenSea last checked timestamp: ${
        window.previousLastCheckedTimestamp === null
          ? "not set"
          : formatTimestamp(window.previousLastCheckedTimestamp)
      }`,
    );
  }

  if (window.overlapSeconds !== undefined) {
    lines.push(`  overlap seconds: ${window.overlapSeconds}`);
  }

  if (window.initializedFromStartup) {
    lines.push("  initialized latest checkpoint from startup timestamp");
  }

  lines.push(`  after timestamp: ${formatOptionalTimestamp(window.after)}`);
  lines.push(`  before/through timestamp: ${formatOptionalTimestamp(window.before)}`);

  if (window.nextLastCheckedTimestamp !== undefined) {
    lines.push(`  next last checked timestamp: ${formatTimestamp(window.nextLastCheckedTimestamp)}`);
  }

  return lines.join("\n");
}

export function formatTimestamp(timestamp: number): string {
  return `${timestamp} (${new Date(timestamp * 1000).toISOString()})`;
}

function formatOptionalTimestamp(timestamp: number | undefined): string {
  return timestamp === undefined ? "not set" : formatTimestamp(timestamp);
}
