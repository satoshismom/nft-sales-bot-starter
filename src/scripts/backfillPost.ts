import { BackfillPostError, parseBackfillArgs, runBackfillPost } from "../backfillPost.js";
import { ConfigError, loadConfig } from "../config.js";
import { ensureStorageFiles } from "../store.js";

const config = loadConfig();

try {
  await ensureStorageFiles();
  const options = parseBackfillArgs(process.argv.slice(2));
  await runBackfillPost(config, options, {
    log: console.log,
  });
} catch (error) {
  if (error instanceof BackfillPostError || error instanceof ConfigError) {
    console.error(error.message);
    process.exitCode = 1;
  } else {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Backfill post failed: ${message}`);
    process.exitCode = 1;
  }
}
