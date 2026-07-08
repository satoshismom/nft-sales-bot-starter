import { describe, expect, it } from "vitest";
import { chooseRecapCardImage } from "../src/cards.js";
import { computeRecapStats } from "../src/recap.js";
import { sale } from "./helpers.js";

describe("recap card image choice", () => {
  it("chooses the highest-sale CC0mon image when sales exist", () => {
    const stats = computeRecapStats([
      sale({ tokenId: "11", priceEth: 0.25 }),
      sale({ tokenId: "22", priceEth: 1.5 }),
    ]);

    expect(chooseRecapCardImage(stats, () => 777)).toEqual({
      tokenId: "22",
      source: "highest-sale",
    });
  });

  it("falls back to a random CC0mon token when there are no sales", () => {
    const stats = computeRecapStats([]);

    expect(chooseRecapCardImage(stats, () => 777)).toEqual({
      tokenId: "777",
      source: "random",
    });
  });
});
