import { describe, expect, it } from "vitest";
import {
  formatDailyRecapTweet,
  formatSpeciesList,
  formatSingleSaleTweet,
  formatSweepTweet,
  PUBLIC_TWEET_FOOTER,
} from "../src/tweets.js";
import { computeRecapStats } from "../src/recap.js";
import { groupSalesIntoPosts } from "../src/grouping.js";
import { sale } from "./helpers.js";

describe("tweet formatting", () => {
  it("formats a single sale under the tweet length limit", () => {
    const tweet = formatSingleSaleTweet(
      sale({ tokenId: "123", priceEth: 0.42 }),
      "0xabcd...1234",
      "vitalik.eth",
      "https://opensea.io/collection/cc0mon",
    );

    expect(tweet).toContain("CC0mon #123");
    expect(tweet).toContain("Bought for 0.42 ETH");
    expect(tweet).toContain(PUBLIC_TWEET_FOOTER);
    expect(tweet).not.toContain("be a CC0mon");
    expectNoRawUrls(tweet);
    expect(tweet.length).toBeLessThanOrEqual(280);
  });

  it("formats a single sale with the API species name exactly", () => {
    const tweet = formatSingleSaleTweet(
      sale({ tokenId: "4110", priceEth: 0.42 }),
      "daemo.eth",
      "0x2d91...47ef",
      "https://opensea.io/collection/cc0mon",
      "Slowlava #199",
    );

    expect(tweet.split("\n")[0]).toBe("Slowlava #199");
    expect(tweet).not.toContain("CC0mon #4110");
    expectNoRawUrls(tweet);
    expect(tweet.length).toBeLessThanOrEqual(280);
  });

  it("falls back to token ID for single sale display when metadata is unavailable", () => {
    const tweet = formatSingleSaleTweet(
      sale({ tokenId: "4110", priceEth: 0.42 }),
      "daemo.eth",
      "0x2d91...47ef",
      "https://opensea.io/collection/cc0mon",
    );

    expect(tweet.split("\n")[0]).toBe("CC0mon #4110");
    expectNoRawUrls(tweet);
    expect(tweet.length).toBeLessThanOrEqual(280);
  });

  it("displays WETH single sales as ETH", () => {
    const tweet = formatSingleSaleTweet(
      sale({ tokenId: "3863", priceEth: 0.0032, currency: "WETH" }),
      "0xe4ce...aa65",
      "0xd3d1...485c",
      "https://opensea.io/collection/cc0mon",
    );

    expect(tweet).toContain("Bought for 0.0032 ETH");
    expect(tweet).not.toContain("WETH");
    expectNoRawUrls(tweet);
  });

  it("formats a sweep under the tweet length limit", () => {
    const posts = groupSalesIntoPosts(
      Array.from({ length: 12 }, (_, index) =>
        sale({
          txHash: "0xsweep",
          tokenId: String(index + 1),
          logIndex: index,
          priceEth: 0.1,
        }),
      ),
    );
    const sweep = posts[0];

    expect(sweep?.kind).toBe("sweep");
    if (sweep?.kind !== "sweep") {
      throw new Error("expected sweep");
    }

    const tweet = formatSweepTweet(sweep, "vitalik.eth", "https://opensea.io/collection/cc0mon");
    expect(tweet).toContain("12x CC0mon Sweep!");
    expect(tweet).toContain(PUBLIC_TWEET_FOOTER);
    expect(tweet).not.toContain("be a CC0mon");
    expectNoRawUrls(tweet);
    expect(tweet.length).toBeLessThanOrEqual(280);
  });

  it("aggregates duplicate sweep species by exact species name", () => {
    const posts = groupSalesIntoPosts([
      sale({ txHash: "0xsweep", tokenId: "4807", logIndex: 1 }),
      sale({ txHash: "0xsweep", tokenId: "7922", logIndex: 2 }),
      sale({ txHash: "0xsweep", tokenId: "4049", logIndex: 3 }),
    ]);
    const sweep = posts[0];

    expect(sweep?.kind).toBe("sweep");
    if (sweep?.kind !== "sweep") {
      throw new Error("expected sweep");
    }

    const tweet = formatSweepTweet(
      sweep,
      "buyer.eth",
      "https://opensea.io/collection/cc0mon",
      ["Hellplate #216", "Hellplate #216", "Pterodoom #49"],
    );

    expect(tweet).toContain("2x Hellplate #216, Pterodoom #49");
    expect(tweet).not.toContain("1x Pterodoom #49");
    expect(tweet).not.toContain("#4807");
    expectNoRawUrls(tweet);
    expect(tweet.length).toBeLessThanOrEqual(280);
  });

  it("omits 1x for single sweep species", () => {
    expect(formatSpeciesList(["Hellplate #216", "Pterodoom #49"])).toBe(
      "Hellplate #216, Pterodoom #49",
    );
  });

  it("truncates long sweep species lists cleanly", () => {
    const labels = [
      "Reallylongspeciesalpha #100",
      "Reallylongspeciesbeta #101",
      "Reallylongspeciesgamma #102",
      "Reallylongspeciesdelta #103",
      "Reallylongspeciesepsilon #104",
    ];
    const formatted = formatSpeciesList(labels, 72);

    expect(formatted).toMatch(/ \+\d+ more$/);
    expect(formatted.length).toBeLessThanOrEqual(72);
  });

  it("displays WETH sweep totals as ETH", () => {
    const posts = groupSalesIntoPosts([
      sale({
        txHash: "0xsweep",
        tokenId: "4343",
        logIndex: 1,
        priceEth: 0.1,
        currency: "WETH",
      }),
      sale({
        txHash: "0xsweep",
        tokenId: "4354",
        logIndex: 2,
        priceEth: 0.2,
        currency: "WETH",
      }),
    ]);
    const sweep = posts[0];

    expect(sweep?.kind).toBe("sweep");
    if (sweep?.kind !== "sweep") {
      throw new Error("expected sweep");
    }

    const tweet = formatSweepTweet(sweep, "buyer.eth", "https://opensea.io/collection/cc0mon");
    expect(tweet).toContain("Bought for 0.3 ETH");
    expect(tweet).not.toContain("WETH");
    expectNoRawUrls(tweet);
  });

  it("formats daily recap from recap stats", () => {
    const stats = computeRecapStats([
      sale({ tokenId: "1", priceEth: 0.1 }),
      sale({ tokenId: "2", priceEth: 0.4 }),
      sale({ tokenId: "3", priceEth: 0.2 }),
    ]);
    const tweet = formatDailyRecapTweet(stats, "https://opensea.io/collection/cc0mon");

    expect(tweet).toContain("3 sales");
    expect(tweet).toContain("0.7 ETH volume");
    expect(tweet).toContain("Highest sale: CC0mon #2 (0.4 ETH)");
    expect(tweet).toContain(PUBLIC_TWEET_FOOTER);
    expect(tweet).not.toContain("cc0mon.com");
    expectNoRawUrls(tweet);
    expect(tweet.length).toBeLessThanOrEqual(280);
  });

  it("labels mixed ETH and WETH recap volume as ETH volume", () => {
    const stats = computeRecapStats([
      sale({ tokenId: "1", priceEth: 0.4, currency: "ETH" }),
      sale({ tokenId: "2", priceEth: 0.6, currency: "WETH" }),
    ]);
    const tweet = formatDailyRecapTweet(stats, "https://opensea.io/collection/cc0mon");

    expect(tweet).toContain("1 ETH volume");
    expect(tweet).toContain("Highest sale: CC0mon #2 (0.6 ETH)");
    expect(tweet).not.toContain("WETH");
    expectNoRawUrls(tweet);
  });

  it("can include links when explicitly requested", () => {
    const singleTweet = formatSingleSaleTweet(
      sale({ tokenId: "123", priceEth: 0.42 }),
      "seller.eth",
      "buyer.eth",
      "https://opensea.io/collection/cc0mon",
      "Slowlava #199",
      { includeLinks: true },
    );
    const sweepPosts = groupSalesIntoPosts([
      sale({ txHash: "0xsweep", tokenId: "1", logIndex: 1 }),
      sale({ txHash: "0xsweep", tokenId: "2", logIndex: 2 }),
    ]);
    const sweep = sweepPosts[0];
    if (sweep?.kind !== "sweep") {
      throw new Error("expected sweep");
    }
    const sweepTweet = formatSweepTweet(
      sweep,
      "buyer.eth",
      "https://opensea.io/collection/cc0mon",
      ["Hellplate #216", "Pterodoom #49"],
      { includeLinks: true },
    );
    const recapTweet = formatDailyRecapTweet(
      computeRecapStats([sale({ tokenId: "1", priceEth: 0.1 })]),
      "https://opensea.io/collection/cc0mon",
      { includeLinks: true },
    );

    expect(singleTweet).toContain(`${PUBLIC_TWEET_FOOTER} https://opensea.io/collection/cc0mon`);
    expect(sweepTweet).toContain(`${PUBLIC_TWEET_FOOTER} https://opensea.io/collection/cc0mon`);
    expect(recapTweet).toContain(`${PUBLIC_TWEET_FOOTER} https://opensea.io/collection/cc0mon`);
  });
});

function expectNoRawUrls(tweet: string): void {
  expect(tweet).not.toContain("https://");
  expect(tweet).not.toContain("cc0mon.com");
  expect(tweet).not.toContain("opensea.io");
}
