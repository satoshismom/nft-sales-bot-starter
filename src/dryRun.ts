import {
  ConfigError,
  assertLiveLaunchAllowed,
  assertXCredentials,
  loadConfig,
  formatMissingSalesSourceMessage,
  missingSalesSourceSetup,
  type BotConfig,
} from "./config.js";
import { createCc0monNameResolver } from "./cc0mon.js";
import { buildDailyRecap, type DailyRecapResult } from "./dailyRecap.js";
import { createEnsResolver } from "./ens.js";
import { groupSalesIntoPosts, filterUnpostedCandidates } from "./grouping.js";
import { renderRecapCard } from "./cards.js";
import { preparePostCandidate } from "./postPreparation.js";
import { DryRunSetupError } from "./sources/alchemySales.js";
import { formatTimestamp } from "./openSeaWindow.js";
import { isPastDailyRecapTime, todayInTimezone } from "./recapWindow.js";
import { fetchSalesFromSources, type FetchSalesFromSourcesResult } from "./salesSources.js";
import { postCandidateAndMark } from "./livePosting.js";
import {
  ensureStorageFiles,
  readEnsCache,
  readPostedStore,
  readState,
  writeState,
  writeEnsCache,
  writePostedStore,
} from "./store.js";
import { formatDailyRecapTweet } from "./tweets.js";
import type { StateStore } from "./types.js";
import { createXPoster, formatXPostError, type XPoster } from "./xPoster.js";

export type DryRunOptions = {
  limit?: number;
  includeRecapPreview?: boolean;
  debug?: boolean;
};

export async function runDryRun(options: DryRunOptions = {}): Promise<void> {
  const config = loadConfig();
  await ensureStorageFiles();

  try {
    if (!config.dryRun) {
      assertLiveLaunchAllowed(config);
      assertXCredentials(config);
    }

    if (missingSalesSourceSetup(config)) {
      console.log(formatMissingSalesSourceMessage());
      return;
    }

    const poster = config.dryRun ? null : createXPoster(config, { logger: console.log });
    const state = await readState();
    const result = await fetchSalesFromSources(config, {
      limit: options.limit ?? 10,
      debug: options.debug ?? true,
      state,
    });
    const sales = result.mergedSales;

    console.log(
      `Fetched ${sales.length} merged recent CC0mon sale${sales.length === 1 ? "" : "s"}.`,
    );
    logOpenSeaPollSummary(result);

    let posted = await readPostedStore();
    const ensCache = await readEnsCache();
    const ensResolver = createEnsResolver(config, ensCache);
    const cc0monNameResolver = createCc0monNameResolver(config);
    const grouped = groupSalesIntoPosts(sales);
    const candidates = filterUnpostedCandidates(grouped, posted);
    const skippedCandidates = grouped.length - candidates.length;
    let postedCandidates = 0;
    let postingFailed = false;

    console.log(
      `[Posts] candidate count: ${grouped.length}; skipped as already posted: ${skippedCandidates}; unposted: ${candidates.length}`,
    );

    if (candidates.length === 0) {
      console.log("No unposted sale or sweep candidates found.");
    }

    for (const candidate of candidates) {
      const prepared = await preparePostCandidate(candidate, config, ensResolver.displayName, {
        resolveCc0monName: cc0monNameResolver.displayName,
      });

      if (config.dryRun) {
        printDryRunBlock(prepared.title, prepared.tweet, prepared.cardPath);
        continue;
      }

      try {
        const result = await postCandidateAndMark(
          poster!,
          posted,
          candidate,
          prepared.tweet,
          prepared.cardPath,
        );
        posted = result.posted;
        await writePostedStore(posted);
        postedCandidates += 1;
        console.log(`Posted ${prepared.title}: ${result.tweet.url}`);
      } catch (error) {
        console.error(`Failed to post ${prepared.title}. It was not marked as posted.`);
        console.error(formatXPostError(error));
        process.exitCode = 1;
        postingFailed = true;
        break;
      }
    }

    await writeEnsCache(ensCache);
    console.log(`[Posts] posted count: ${postedCandidates}; skipped count: ${skippedCandidates}`);

    if (postingFailed) {
      console.log("[OpenSea] last checked timestamp not advanced because posting failed.");
    } else {
      await maybeAdvanceOpenSeaCheckpoint(result, state);
    }

    if (!postingFailed && (options.includeRecapPreview ?? true)) {
      if (config.dryRun) {
        const recap = await prepareDailyRecap(config, options.debug ?? true);
        printDryRunBlock(
          "Daily recap preview from full-day OpenSea window",
          recap.tweet,
          recap.cardPath,
        );
      } else {
        await maybePostDailyRecap(config, poster!, options.debug ?? true);
      }
    }

    console.log("");
    if (config.dryRun) {
      console.log("Dry-run complete. Nothing was posted to X and nothing was marked as posted.");
    } else {
      console.log("Live posting pass complete.");
    }
  } catch (error) {
    if (error instanceof DryRunSetupError) {
      console.log(error.message);
      return;
    }

    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exitCode = 1;
      return;
    }

    const message = error instanceof Error ? error.message : String(error);
    console.error(`Dry-run failed: ${message}`);
    process.exitCode = 1;
  }
}

type PreparedDailyRecap = {
  recap: DailyRecapResult;
  tweet: string;
  cardPath: string;
};

async function maybePostDailyRecap(
  config: BotConfig,
  poster: XPoster,
  debug: boolean,
): Promise<void> {
  const state = await readState();
  const today = todayInTimezone(config.timezone);

  if (state.lastRecapDate === today) {
    console.log(`Daily recap already posted for ${today}; skipping.`);
    return;
  }

  if (!isPastDailyRecapTime(config.dailyRecapTime, config.timezone)) {
    console.log(`Daily recap not due yet (${config.dailyRecapTime} ${config.timezone}); skipping.`);
    return;
  }

  const recap = await prepareDailyRecap(config, debug);
  const result = await poster.postTweetWithMedia(recap.tweet, recap.cardPath);
  const latestState = await readState();
  await writeState({
    ...latestState,
    lastRecapDate: today,
  });
  console.log(`Posted daily recap: ${result.url}`);
}

async function prepareDailyRecap(config: BotConfig, debug: boolean): Promise<PreparedDailyRecap> {
  const recap = await buildDailyRecap(config, {
    debug,
    debugLog: console.log,
  });
  logDailyRecapSummary(recap);

  return {
    recap,
    tweet: formatDailyRecapTweet(recap.stats, config.collectionUrl, {
      includeLinks: config.includeLinks,
    }),
    cardPath: await renderRecapCard(recap.stats, config),
  };
}

async function maybeAdvanceOpenSeaCheckpoint(
  result: FetchSalesFromSourcesResult,
  state: StateStore,
): Promise<void> {
  const window = result.openSeaWindow;

  if (!window?.shouldAdvanceState) {
    return;
  }

  const openSeaResult = result.sourceResults.find(
    (sourceResult) => sourceResult.source === "opensea",
  );

  if (!openSeaResult || openSeaResult.skipped || openSeaResult.error) {
    console.log(
      "[OpenSea] last checked timestamp not advanced because the OpenSea poll did not succeed.",
    );
    return;
  }

  if (window.nextLastCheckedTimestamp === undefined) {
    console.log("[OpenSea] last checked timestamp not advanced because no next timestamp was resolved.");
    return;
  }

  await writeState({
    ...state,
    lastRunAt: new Date().toISOString(),
    openSeaStartupTimestamp: window.startupTimestamp ?? state.openSeaStartupTimestamp,
    openSeaLastCheckedTimestamp: window.nextLastCheckedTimestamp,
  });
  console.log(
    `[OpenSea] updated last checked timestamp: ${formatTimestamp(window.nextLastCheckedTimestamp)}`,
  );
}

function logOpenSeaPollSummary(result: FetchSalesFromSourcesResult): void {
  const openSeaResult = result.sourceResults.find(
    (sourceResult) => sourceResult.source === "opensea",
  );

  if (!openSeaResult || openSeaResult.skipped) {
    return;
  }

  if (openSeaResult.error) {
    console.log(`[OpenSea] poll summary: failed (${openSeaResult.error})`);
    return;
  }

  console.log(
    `[OpenSea] poll summary: raw events=${openSeaResult.rawEventCount ?? "unknown"}; normalized sales=${
      openSeaResult.normalizedSaleCount ?? openSeaResult.sales.length
    }`,
  );
}

function logDailyRecapSummary(recap: DailyRecapResult): void {
  console.log(
    `[Recap] window ${recap.window.date} ${recap.window.timezone}: ${recap.window.startTimestamp} (${recap.window.startIso}) -> ${recap.window.endTimestamp} (${recap.window.endIso})`,
  );
  console.log(
    `[Recap] OpenSea raw events=${recap.openSea.rawEventCount}; normalized sales=${recap.openSea.normalizedSaleCount}`,
  );
  console.log(
    `[Recap] computed sales=${recap.stats.salesCount}; volume=${recap.stats.volumeEth}; highest=${
      recap.stats.highestSale ? `#${recap.stats.highestSale.tokenId}` : "none"
    }`,
  );
}

function printDryRunBlock(title: string, tweet: string, cardPath: string): void {
  console.log("");
  console.log("=".repeat(72));
  console.log(title);
  console.log("-".repeat(72));
  console.log(tweet);
  console.log("-".repeat(72));
  console.log(`PNG: ${cardPath}`);
}
