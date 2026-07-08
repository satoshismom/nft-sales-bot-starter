import { describe, expect, it } from "vitest";
import { computeRecapStats } from "../src/recap.js";
import { sale } from "./helpers.js";

describe("recap math", () => {
  it("counts sales, sums volume, and picks the highest sale", () => {
    const stats = computeRecapStats(
      [
        sale({ tokenId: "11", priceEth: 0.25 }),
        sale({ tokenId: "22", priceEth: 1.5 }),
        sale({ tokenId: "33", priceEth: 0.75 }),
      ],
      { floorEth: 0.4, holders: 1874 },
    );

    expect(stats.salesCount).toBe(3);
    expect(stats.volumeEth).toBe(2.5);
    expect(stats.volumeLabel).toBe("ETH volume");
    expect(stats.highestSale?.tokenId).toBe("22");
    expect(stats.floorEth).toBe(0.4);
    expect(stats.holders).toBe(1874);
  });

  it("labels mixed ETH and WETH volume as ETH volume", () => {
    const stats = computeRecapStats([
      sale({ priceEth: 0.5, currency: "ETH" }),
      sale({ priceEth: 0.75, currency: "WETH" }),
    ]);

    expect(stats.volumeEth).toBe(1.25);
    expect(stats.volumeLabel).toBe("ETH volume");
  });

  it("labels WETH-only volume as ETH volume", () => {
    const stats = computeRecapStats([sale({ priceEth: 0.75, currency: "WETH" })]);

    expect(stats.volumeEth).toBe(0.75);
    expect(stats.volumeLabel).toBe("ETH volume");
  });
});
