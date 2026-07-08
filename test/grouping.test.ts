import { describe, expect, it } from "vitest";
import { filterUnpostedCandidates, groupSalesIntoPosts } from "../src/grouping.js";
import { sale } from "./helpers.js";

describe("sale grouping", () => {
  it("groups two or more same-buyer sales in one tx into a sweep", () => {
    const posts = groupSalesIntoPosts([
      sale({ txHash: "0xsweep", tokenId: "1", logIndex: 1 }),
      sale({ txHash: "0xsweep", tokenId: "2", logIndex: 2 }),
    ]);

    expect(posts).toHaveLength(1);
    expect(posts[0]?.kind).toBe("sweep");
  });

  it("keeps same-tx different-buyer sales as singles", () => {
    const posts = groupSalesIntoPosts([
      sale({ txHash: "0xsplit", tokenId: "1", buyer: "0x1111111111111111111111111111111111111111" }),
      sale({ txHash: "0xsplit", tokenId: "2", buyer: "0x3333333333333333333333333333333333333333" }),
    ]);

    expect(posts.map((post) => post.kind)).toEqual(["single", "single"]);
  });
});

describe("duplicate prevention", () => {
  it("skips singles by saleId and sweeps by transaction hash", () => {
    const single = sale({ saleId: "single-id", txHash: "0xsingle" });
    const sweepA = sale({ txHash: "0xsweep", tokenId: "1", logIndex: 1 });
    const sweepB = sale({ txHash: "0xsweep", tokenId: "2", logIndex: 2 });
    const candidates = groupSalesIntoPosts([single, sweepA, sweepB]);
    const filtered = filterUnpostedCandidates(candidates, {
      saleIds: ["single-id"],
      sweepTxHashes: ["0xsweep"],
    });

    expect(filtered).toEqual([]);
  });

  it("does not repost an already-posted sale seen again through the overlap window", () => {
    const overlapped = sale({ saleId: "overlap-id", txHash: "0xoverlap", tokenId: "1" });
    const fresh = sale({ saleId: "fresh-id", txHash: "0xfresh", tokenId: "2" });
    const filtered = filterUnpostedCandidates(groupSalesIntoPosts([overlapped, fresh]), {
      saleIds: ["overlap-id"],
      sweepTxHashes: [],
    });

    expect(filtered).toEqual([{ kind: "single", sale: fresh }]);
  });
});
