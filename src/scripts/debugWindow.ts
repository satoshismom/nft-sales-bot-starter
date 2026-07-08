import {
  loadConfig,
  formatMissingSalesSourceMessage,
  missingSalesSourceSetup,
} from "../config.js";
import { formatOpenSeaWindowDebug, formatTimestamp, resolveOpenSeaEventWindow } from "../openSeaWindow.js";
import { ensureStorageFiles, readState } from "../store.js";

const config = loadConfig();
await ensureStorageFiles();

if (missingSalesSourceSetup(config)) {
  console.log(formatMissingSalesSourceMessage());
  process.exit(0);
}

const state = await readState();
const nowSeconds = Math.floor(Date.now() / 1000);
const window = resolveOpenSeaEventWindow(config, {
  state,
  nowSeconds,
});

console.log("CC0mon OpenSea polling window debug");
console.log("Dry-run only. Nothing will be posted or marked as posted.");
console.log("");
console.log(`Current timestamp: ${formatTimestamp(nowSeconds)}`);
console.log(
  `State last checked: ${
    state.openSeaLastCheckedTimestamp === null
      ? "not set"
      : formatTimestamp(state.openSeaLastCheckedTimestamp)
  }`,
);
console.log(
  `State startup timestamp: ${
    state.openSeaStartupTimestamp === null ? "not set" : formatTimestamp(state.openSeaStartupTimestamp)
  }`,
);
console.log("");
console.log(formatOpenSeaWindowDebug(window));
