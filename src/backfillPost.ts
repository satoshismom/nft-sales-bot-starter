import type { BotConfig } from "./config.js";
import { createCc0monNameResolver } from "./cc0mon.js";
import { assertXCredentials, hasOpenSeaSalesSource } from "./config.js";
import { createEnsResolver } from "./ens.js";
import { filterUnpostedCandidates, groupSalesIntoPosts } from "./grouping.js";
import { postCandidateAndMark } from "./livePosting.js";
import {
  preparePostCandidate,
  type CandidateRenderers,
  type PreparedCandidate,
} from "./postPreparation.js";
import {
  readEnsCache,
  readPostedStore,
  writeEnsCache,
  writePostedStore,
} from "./store.js";
import {
  fetchOpenSeaSalesDetailed,
  type FetchOpenSeaSalesDetailedResult,
  type FetchOpenSeaSalesOptions,
} from "./sources/openSeaEvents.js";
import type { EnsCache, PostedStore } from "./types.js";
import { createXPoster, formatXPostError, type XPoster } from "./xPoster.js";

export const MAX_BACKFILL_HOURS = 24;

export class BackfillPostError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackfillPostError";
  }
}

export type BackfillPostOptions = {
  hours: number;
  live: boolean;
  now?: Date;
  debug?: boolean;
};

export type BackfillPostDeps = CandidateRenderers & {
  fetchOpenSeaDetailed?: (
    config: BotConfig,
    options: FetchOpenSeaSalesOptions,
  ) => Promise<FetchOpenSeaSalesDetailedResult>;
  readPostedStore?: () => Promise<PostedStore>;
  writePostedStore?: (posted: PostedStore) => Promise<void>;
  readEnsCache?: () => Promise<EnsCache>;
  writeEnsCache?: (cache: EnsCache) => Promise<void>;
  createPoster?: (config: BotConfig) => XPoster;
  displayName?: (address: string) => Promise<string>;
  log?: (message: string) => void;
};

export type BackfillPostResult = {
  after: number;
  before: number;
  dryRun: boolean;
  rawEventCount: number;
  normalizedSaleCount: number;
  groupedCandidateCount: number;
  skippedCandidateCount: number;
  prepared: PreparedCandidate[];
  postedCount: number;
};

export async function runBackfillPost(
  config: BotConfig,
  options: BackfillPostOptions,
  deps: BackfillPostDeps = {},
): Promise<BackfillPostResult> {
  validateBackfillOptions(config, options);

  const log = deps.log ?? console.log;
  const shouldPost = options.live && !config.dryRun;
  const nowSeconds = Math.floor((options.now?.getTime() ?? Date.now()) / 1000);
  const hours = normalizeBackfillHours(options.hours);
  const after = nowSeconds - hours * 60 * 60;
  const before = nowSeconds;
  const fetchDetailed = deps.fetchOpenSeaDetailed ?? fetchOpenSeaSalesDetailed;
  const readPosted = deps.readPostedStore ?? readPostedStore;
  const writePosted = deps.writePostedStore ?? writePostedStore;
  const readEns = deps.readEnsCache ?? readEnsCache;
  const writeEns = deps.writeEnsCache ?? writeEnsCache;

  log("CC0mon manual backfill post");
  log(shouldPost ? "LIVE mode: posts will be sent to X." : "Preview mode: nothing will be posted.");
  log(`Window: last ${hours} hour${hours === 1 ? "" : "s"}`);
  log(`OpenSea after timestamp: ${after} (${new Date(after * 1000).toISOString()})`);
  log(`OpenSea before timestamp: ${before} (${new Date(before * 1000).toISOString()})`);

  const openSea = await fetchDetailed(config, {
    limit: 5_000,
    maxPages: 25,
    after,
    before,
    debug: options.debug ?? true,
    debugLog: log,
  });

  log(`OpenSea raw event count: ${openSea.rawEventCount}`);
  log(`OpenSea normalized sale count: ${openSea.normalizedSaleCount}`);

  let posted = await readPosted();
  const ensCache = await readEns();
  const ensResolver = deps.displayName ? null : createEnsResolver(config, ensCache);
  const displayName = deps.displayName ?? ensResolver!.displayName;
  const cc0monNameResolver = deps.resolveCc0monName
    ? null
    : createCc0monNameResolver(config);
  const resolveCc0monName =
    deps.resolveCc0monName ?? cc0monNameResolver!.displayName;
  const grouped = groupSalesIntoPosts(openSea.sales);
  const candidates = filterUnpostedCandidates(grouped, posted);
  const skippedCandidateCount = grouped.length - candidates.length;
  const prepared: PreparedCandidate[] = [];

  log(`Backfill grouped candidate count: ${grouped.length}`);
  log(`Backfill skipped already-posted count: ${skippedCandidateCount}`);
  log(`Backfill unposted candidate count: ${candidates.length}`);

  for (const candidate of candidates) {
    prepared.push(
      await preparePostCandidate(candidate, config, displayName, {
        renderSingleSaleCard: deps.renderSingleSaleCard,
        renderSweepCard: deps.renderSweepCard,
        resolveCc0monName,
      }),
    );
  }

  if (prepared.length === 0) {
    log("No unposted sale or sweep candidates found for this backfill window.");
  }

  const poster = shouldPost ? deps.createPoster?.(config) ?? createXPoster(config) : null;
  let postedCount = 0;

  for (let index = 0; index < prepared.length; index += 1) {
    const candidate = candidates[index]!;
    const preparedPost = prepared[index]!;
    printBackfillPreview(log, preparedPost, index + 1, prepared.length);

    if (!shouldPost) {
      continue;
    }

    try {
      const result = await postCandidateAndMark(
        poster!,
        posted,
        candidate,
        preparedPost.tweet,
        preparedPost.cardPath,
      );
      posted = result.posted;
      await writePosted(posted);
      postedCount += 1;
      log(`Posted ${preparedPost.title}: ${result.tweet.url}`);
    } catch (error) {
      log(`Failed to post ${preparedPost.title}. It was not marked as posted.`);
      log(formatXPostError(error));
      throw error;
    }
  }

  await writeEns(ensCache);
  log(
    shouldPost
      ? `Backfill live complete. Posted ${postedCount} candidate${postedCount === 1 ? "" : "s"}.`
      : "Backfill preview complete. Nothing was posted or marked as posted.",
  );

  return {
    after,
    before,
    dryRun: !shouldPost,
    rawEventCount: openSea.rawEventCount,
    normalizedSaleCount: openSea.normalizedSaleCount,
    groupedCandidateCount: grouped.length,
    skippedCandidateCount,
    prepared,
    postedCount,
  };
}

export function validateBackfillOptions(config: BotConfig, options: BackfillPostOptions): void {
  if (!hasOpenSeaSalesSource(config)) {
    throw new BackfillPostError("Manual backfill requires OPENSEA_API_KEY.");
  }

  const hours = normalizeBackfillHours(options.hours);
  if (hours > MAX_BACKFILL_HOURS) {
    throw new BackfillPostError(
      `Refusing manual backfill for ${hours} hours. The maximum is ${MAX_BACKFILL_HOURS} hours.`,
    );
  }

  if (options.live && config.dryRun) {
    throw new BackfillPostError(
      "Refusing live backfill because DRY_RUN=true. Use DRY_RUN=false with --live to post.",
    );
  }

  if (options.live) {
    assertXCredentials(config);
  }
}

export function parseBackfillArgs(args: string[]): BackfillPostOptions {
  let hours = 6;
  let live = false;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;

    if (arg === "--live") {
      live = true;
      continue;
    }

    if (arg === "--hours") {
      const value = args[index + 1];
      if (value === undefined) {
        throw new BackfillPostError("--hours requires a value.");
      }
      hours = Number(value);
      index += 1;
      continue;
    }

    if (arg.startsWith("--hours=")) {
      hours = Number(arg.slice("--hours=".length));
      continue;
    }

    throw new BackfillPostError(`Unknown backfill-post argument: ${arg}`);
  }

  return { hours, live };
}

function normalizeBackfillHours(hours: number): number {
  if (!Number.isFinite(hours) || hours <= 0) {
    throw new BackfillPostError("--hours must be a positive number.");
  }

  return Math.ceil(hours);
}

function printBackfillPreview(
  log: (message: string) => void,
  prepared: PreparedCandidate,
  index: number,
  total: number,
): void {
  log("");
  log("=".repeat(72));
  log(`Backfill post ${index}/${total}: ${prepared.title}`);
  log("-".repeat(72));
  log(prepared.tweet);
  log("-".repeat(72));
  log(`PNG: ${prepared.cardPath}`);
}
