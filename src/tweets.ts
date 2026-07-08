import type { NormalizedSale, RecapStats, SweepPost } from "./types.js";
import { publicCurrencySymbol } from "./displayCurrency.js";
import { fallbackCc0monLabel } from "./cc0mon.js";

const MAX_TWEET_LENGTH = 280;
export const PUBLIC_TWEET_FOOTER = "Adopt your @CC0_mon 👾";

export type TweetLinkOptions = {
  includeLinks?: boolean;
};

export function formatEth(value: number): string {
  if (!Number.isFinite(value)) {
    return "0";
  }

  if (Math.abs(value) >= 1) {
    return value.toFixed(3).replace(/\.?0+$/, "");
  }

  return value.toFixed(4).replace(/\.?0+$/, "");
}

export function formatSingleSaleTweet(
  sale: NormalizedSale,
  sellerDisplay: string,
  buyerDisplay: string,
  collectionUrl: string,
  saleLabel = fallbackCc0monLabel(sale.tokenId),
  options: TweetLinkOptions = {},
): string {
  return enforceTweetLength(
    [
      saleLabel,
      "",
      `Bought for ${formatEth(sale.priceEth)} ${publicCurrencySymbol(sale.currency)}`,
      `from ${compactDisplayName(sellerDisplay)} to ${compactDisplayName(buyerDisplay)}`,
      "",
      formatPublicFooter(collectionUrl, options),
    ].join("\n"),
  );
}

export function formatSweepTweet(
  sweep: SweepPost,
  buyerDisplay: string,
  collectionUrl: string,
  saleLabels = sweep.sales.map((sale) => fallbackCc0monLabel(sale.tokenId)),
  options: TweetLinkOptions = {},
): string {
  return enforceTweetLength(
    [
      `${sweep.sales.length}x CC0mon Sweep!`,
      formatSpeciesList(saleLabels),
      "",
      `Bought for ${formatEth(sweep.totalPriceEth)} ${publicCurrencySymbol(sweep.currency)}`,
      `by ${compactDisplayName(buyerDisplay)}`,
      "",
      formatPublicFooter(collectionUrl, options),
    ].join("\n"),
  );
}

export function formatDailyRecapTweet(
  stats: RecapStats,
  recapUrl: string,
  options: TweetLinkOptions = {},
): string {
  const lines = [
    "CC0mon Daily Recap",
    "",
    `${stats.salesCount} ${stats.salesCount === 1 ? "sale" : "sales"}`,
    `${formatEth(stats.volumeEth)} ${stats.volumeLabel}`,
  ];

  if (stats.highestSale) {
    lines.push(
      `Highest sale: CC0mon #${stats.highestSale.tokenId} (${formatEth(
        stats.highestSale.priceEth,
      )} ${publicCurrencySymbol(stats.highestSale.currency)})`,
    );
  }

  if (stats.floorEth !== undefined) {
    lines.push(`Floor: ${formatEth(stats.floorEth)} ETH`);
  }

  if (stats.holders !== undefined) {
    lines.push(`Holders: ${stats.holders.toLocaleString("en-US")}`);
  }

  lines.push("", formatPublicFooter(recapUrl, options));

  return enforceTweetLength(lines.join("\n"));
}

export function formatTokenList(tokenIds: string[], maxLength = 120): string {
  const parts: string[] = [];

  for (const tokenId of tokenIds) {
    const next = `#${tokenId}`;
    const candidate = [...parts, next].join(", ");

    if (candidate.length > maxLength) {
      const remaining = tokenIds.length - parts.length;
      parts.push(`+${remaining} more`);
      break;
    }

    parts.push(next);
  }

  return parts.join(", ");
}

export function formatSpeciesList(labels: string[], maxLength = 120): string {
  const counts = new Map<string, number>();

  for (const label of labels) {
    const trimmed = label.trim();
    if (!trimmed) {
      continue;
    }

    counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
  }

  const items = [...counts.entries()].map(([label, count]) =>
    count > 1 ? `${count}x ${label}` : label,
  );

  return truncateDisplayItems(items, maxLength);
}

function compactDisplayName(value: string): string {
  if (value.length <= 42) {
    return value;
  }

  return `${value.slice(0, 24)}...${value.slice(-10)}`;
}

function formatPublicFooter(url: string, options: TweetLinkOptions): string {
  return options.includeLinks ? `${PUBLIC_TWEET_FOOTER} ${url}` : PUBLIC_TWEET_FOOTER;
}

function enforceTweetLength(tweet: string): string {
  if (tweet.length <= MAX_TWEET_LENGTH) {
    return tweet;
  }

  return `${tweet.slice(0, MAX_TWEET_LENGTH - 1).trimEnd()}…`;
}

function truncateDisplayItems(items: string[], maxLength: number): string {
  if (items.length === 0) {
    return "";
  }

  const selected: string[] = [];

  for (const item of items) {
    const candidateItems = [...selected, item];
    const remainingAfterCandidate = items.length - candidateItems.length;
    const candidate = withMoreSuffix(candidateItems, remainingAfterCandidate);

    if (candidate.length <= maxLength) {
      selected.push(item);
      continue;
    }

    break;
  }

  if (selected.length === items.length) {
    return selected.join(", ");
  }

  let remaining = items.length - selected.length;
  while (selected.length > 0 && withMoreSuffix(selected, remaining).length > maxLength) {
    selected.pop();
    remaining += 1;
  }

  if (selected.length > 0) {
    return withMoreSuffix(selected, remaining);
  }

  const suffix = items.length > 1 ? ` +${items.length - 1} more` : "";
  const available = Math.max(1, maxLength - suffix.length);
  return `${truncateText(items[0]!, available)}${suffix}`;
}

function withMoreSuffix(items: string[], remaining: number): string {
  const prefix = items.join(", ");
  return remaining > 0 ? `${prefix} +${remaining} more` : prefix;
}

function truncateText(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }

  if (maxLength <= 1) {
    return value.slice(0, maxLength);
  }

  return `${value.slice(0, maxLength - 1).trimEnd()}…`;
}
