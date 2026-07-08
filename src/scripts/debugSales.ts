import {
  loadConfig,
  formatMissingSalesSourceMessage,
  missingSalesSourceSetup,
} from "../config.js";
import { fetchSalesFromSources } from "../salesSources.js";
import { formatEth } from "../tweets.js";

const config = loadConfig();

if (missingSalesSourceSetup(config)) {
  console.log(formatMissingSalesSourceMessage());
  process.exit(0);
}

try {
  console.log("CC0mon sales fetch debug");
  console.log("Dry-run only. Nothing will be posted or marked as posted.");
  console.log("");

  const result = await fetchSalesFromSources(config, {
    limit: 25,
    debug: true,
  });
  const sales = result.mergedSales;

  console.log("");
  console.log(`Alchemy result count: ${result.alchemySales.length}`);
  console.log(`OpenSea result count: ${result.openSeaSales.length}`);
  console.log(`Merged normalized count: ${sales.length}`);

  if (sales.length === 0) {
    console.log(
      "No normalized CC0mon sales were returned by the configured sales sources.",
    );
    process.exit(0);
  }

  for (const sale of sales.slice(0, 10)) {
    console.log(
      [
        `#${sale.tokenId}`,
        `${formatEth(sale.priceEth)} ${sale.currency}`,
        sale.blockNumber !== undefined
          ? `block=${sale.blockNumber.toString()}`
          : `eventTimestamp=${sale.eventTimestamp ?? "unknown"}`,
        `tx=${sale.txHash}`,
        `buyer=${sale.buyer}`,
        `seller=${sale.seller}`,
        sale.marketplace ? `marketplace=${sale.marketplace}` : undefined,
      ]
        .filter(Boolean)
        .join(" | "),
    );
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Debug sales failed: ${message}`);
  process.exitCode = 1;
}
