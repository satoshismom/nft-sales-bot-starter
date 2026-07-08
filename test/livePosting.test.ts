import { describe, expect, it } from "vitest";
import { postCandidateAndMark } from "../src/livePosting.js";
import type { PostedStore, PostCandidate } from "../src/types.js";
import type { XPoster } from "../src/xPoster.js";
import { sale } from "./helpers.js";

const emptyPosted: PostedStore = {
  saleIds: [],
  sweepTxHashes: [],
};

describe("live posting marking", () => {
  it("does not mark a sale as posted when X posting fails", async () => {
    const candidate: PostCandidate = {
      kind: "single",
      sale: sale({ saleId: "sale-1" }),
    };
    const poster: XPoster = {
      async postTweetWithMedia() {
        throw new Error("X is not having it");
      },
    };

    await expect(
      postCandidateAndMark(poster, emptyPosted, candidate, "tweet", "/tmp/card.png"),
    ).rejects.toThrow("X is not having it");
    expect(emptyPosted).toEqual({ saleIds: [], sweepTxHashes: [] });
  });

  it("marks a sale as posted only after X posting succeeds", async () => {
    const candidate: PostCandidate = {
      kind: "single",
      sale: sale({ saleId: "sale-1" }),
    };
    const poster: XPoster = {
      async postTweetWithMedia() {
        return {
          id: "123",
          url: "https://x.com/i/web/status/123",
          text: "tweet",
        };
      },
    };

    const result = await postCandidateAndMark(
      poster,
      emptyPosted,
      candidate,
      "tweet",
      "/tmp/card.png",
    );

    expect(result.posted).toEqual({
      saleIds: ["sale-1"],
      sweepTxHashes: [],
    });
    expect(result.tweet.id).toBe("123");
  });

  it("marks a sweep transaction as posted after X posting succeeds", async () => {
    const candidate: PostCandidate = {
      kind: "sweep",
      txHash: "0xSWEEP",
      buyer: "0x1111111111111111111111111111111111111111",
      sales: [
        sale({ txHash: "0xSWEEP", tokenId: "4343" }),
        sale({ txHash: "0xSWEEP", tokenId: "4354" }),
      ],
      totalPriceEth: 0.2,
      currency: "ETH",
    };
    const poster: XPoster = {
      async postTweetWithMedia() {
        return {
          id: "456",
          url: "https://x.com/i/web/status/456",
          text: "sweep",
        };
      },
    };

    const result = await postCandidateAndMark(
      poster,
      emptyPosted,
      candidate,
      "tweet",
      "/tmp/card.png",
    );

    expect(result.posted).toEqual({
      saleIds: [],
      sweepTxHashes: ["0xsweep"],
    });
  });
});
