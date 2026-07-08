import { mkdir, readFile, writeFile, appendFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import type {
  EnsCache,
  NormalizedSale,
  PostedStore,
  StateStore,
} from "./types.js";

const dataDir = path.resolve("data");
const tmpDir = path.resolve("tmp");

export const storagePaths = {
  dataDir,
  tmpDir,
  state: path.join(dataDir, "state.json"),
  posted: path.join(dataDir, "posted.json"),
  salesLog: path.join(dataDir, "sales-log.jsonl"),
  ensCache: path.join(dataDir, "ens-cache.json"),
};

const defaultState: StateStore = {
  lastProcessedBlock: null,
  lastRunAt: null,
  lastRecapDate: null,
  openSeaLastCheckedTimestamp: null,
  openSeaStartupTimestamp: null,
};

const defaultPosted: PostedStore = {
  saleIds: [],
  sweepTxHashes: [],
};

export async function ensureStorageFiles(): Promise<void> {
  await mkdir(storagePaths.dataDir, { recursive: true });
  await mkdir(storagePaths.tmpDir, { recursive: true });
  await ensureJsonFile(storagePaths.state, defaultState);
  await ensureJsonFile(storagePaths.posted, defaultPosted);
  await ensureJsonFile(storagePaths.ensCache, {});

  if (!existsSync(storagePaths.salesLog)) {
    await writeFile(storagePaths.salesLog, "", "utf8");
  }
}

export async function ensureTmpDir(): Promise<string> {
  await mkdir(storagePaths.tmpDir, { recursive: true });
  return storagePaths.tmpDir;
}

async function ensureJsonFile(pathname: string, value: unknown): Promise<void> {
  if (!existsSync(pathname)) {
    await writeJson(pathname, value);
  }
}

async function readJson<T>(pathname: string, fallback: T): Promise<T> {
  if (!existsSync(pathname)) {
    return fallback;
  }

  const raw = await readFile(pathname, "utf8");
  if (raw.trim().length === 0) {
    return fallback;
  }

  return JSON.parse(raw) as T;
}

async function writeJson(pathname: string, value: unknown): Promise<void> {
  await writeFile(pathname, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export async function readState(): Promise<StateStore> {
  const state = await readJson<Partial<StateStore>>(storagePaths.state, defaultState);

  return {
    ...defaultState,
    ...state,
    openSeaLastCheckedTimestamp: normalizeTimestamp(state.openSeaLastCheckedTimestamp),
    openSeaStartupTimestamp: normalizeTimestamp(state.openSeaStartupTimestamp),
  };
}

export async function writeState(state: StateStore): Promise<void> {
  await writeJson(storagePaths.state, state);
}

export async function readPostedStore(): Promise<PostedStore> {
  const posted = await readJson(storagePaths.posted, defaultPosted);

  return {
    saleIds: Array.isArray(posted.saleIds) ? posted.saleIds : [],
    sweepTxHashes: Array.isArray(posted.sweepTxHashes) ? posted.sweepTxHashes : [],
  };
}

export async function writePostedStore(posted: PostedStore): Promise<void> {
  await writeJson(storagePaths.posted, {
    saleIds: uniqueStrings(posted.saleIds),
    sweepTxHashes: uniqueStrings(posted.sweepTxHashes.map((tx) => tx.toLowerCase())),
  });
}

export async function readEnsCache(): Promise<EnsCache> {
  return readJson(storagePaths.ensCache, {});
}

export async function writeEnsCache(cache: EnsCache): Promise<void> {
  await writeJson(storagePaths.ensCache, cache);
}

export async function appendSalesLog(sales: NormalizedSale[]): Promise<void> {
  if (sales.length === 0) {
    return;
  }

  const seenAt = new Date().toISOString();
  const lines = sales.map((sale) =>
    JSON.stringify({
      seenAt,
      sale: serializeSale(sale),
    }),
  );

  await appendFile(storagePaths.salesLog, `${lines.join("\n")}\n`, "utf8");
}

function serializeSale(sale: NormalizedSale) {
  return {
    ...sale,
    blockNumber: sale.blockNumber?.toString(),
  };
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

function normalizeTimestamp(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  return Math.max(0, Math.floor(value));
}
