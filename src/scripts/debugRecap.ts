import {
  loadConfig,
  formatMissingSalesSourceMessage,
  missingSalesSourceSetup,
} from "../config.js";
import { buildDailyRecap } from "../dailyRecap.js";
import { publicCurrencySymbol } from "../displayCurrency.js";
import { formatEth } from "../tweets.js";

const config = loadConfig();

if (missingSalesSourceSetup(config)) {
  console.log(formatMissingSalesSourceMessage());
  process.exit(0);
}

try {
  console.log("CC0mon daily recap debug");
  console.log("Dry-run only. Nothing will be posted or marked as posted.");
  console.log("");

  const recap = await buildDailyRecap(config, {
    debug: true,
    debugLog: console.log,
  });

  console.log("");
  console.log(`Recap date: ${recap.window.date}`);
  console.log(`Timezone: ${recap.window.timezone}`);
  console.log(
    `Window: ${recap.window.startTimestamp} (${recap.window.startIso}) -> ${recap.window.endTimestamp} (${recap.window.endIso})`,
  );
  console.log(`Raw OpenSea events: ${recap.openSea.rawEventCount}`);
  console.log(`Normalized sales: ${recap.openSea.normalizedSaleCount}`);
  console.log(`Computed sales: ${recap.stats.salesCount}`);
  console.log(`Volume: ${formatEth(recap.stats.volumeEth)} ETH`);

  if (recap.stats.highestSale) {
    console.log(
      `Highest sale: CC0mon #${recap.stats.highestSale.tokenId} (${formatEth(
        recap.stats.highestSale.priceEth,
      )} ${publicCurrencySymbol(recap.stats.highestSale.currency)})`,
    );
  } else {
    console.log("Highest sale: none");
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Debug recap failed: ${message}`);
  process.exitCode = 1;
}
