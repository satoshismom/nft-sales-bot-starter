import { ConfigError, assertLiveLaunchAllowed, assertXCredentials, loadConfig } from "../config.js";
import { renderTestCard } from "../cards.js";
import { ensureStorageFiles } from "../store.js";
import { createXPoster, formatXPostError } from "../xPoster.js";

const TEST_TWEET = ["CC0mon Sales Bot test", "", "dry-run systems online"].join("\n");

const config = loadConfig();
await ensureStorageFiles();

try {
  const cardPath = await renderTestCard();

  if (config.dryRun) {
    console.log("Post-test dry-run. Nothing was posted to X.");
    console.log("");
    console.log(TEST_TWEET);
    console.log("");
    console.log(`PNG: ${cardPath}`);
    process.exit(0);
  }

  assertLiveLaunchAllowed(config);
  assertXCredentials(config);

  console.log("Posting one live CC0mon Sales Bot test tweet...");
  const result = await createXPoster(config, { logger: console.log }).postTweetWithMedia(
    TEST_TWEET,
    cardPath,
  );
  console.log(`Posted test tweet: ${result.url}`);
  console.log("No sale IDs or sweep transactions were marked as posted.");
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message);
  } else {
    console.error(formatXPostError(error));
  }

  process.exitCode = 1;
}
