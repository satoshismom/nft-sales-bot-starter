import { createPublicClient, http } from "viem";
import { mainnet } from "viem/chains";
import type { BotConfig } from "./config.js";

export type SalesBlockRange = {
  currentBlock: bigint;
  fromBlock: bigint;
  toBlock: bigint;
  backfillBlocks: number;
  startMode: string;
};

export async function getCurrentBlock(config: BotConfig): Promise<bigint> {
  if (!config.ethRpcUrl) {
    throw new Error("ETH_RPC_URL is required to read the current Ethereum block.");
  }

  const client = createPublicClient({
    chain: mainnet,
    transport: http(config.ethRpcUrl),
  });

  return client.getBlockNumber();
}

export function computeSalesBlockRange(
  config: BotConfig,
  currentBlock: bigint,
): SalesBlockRange {
  const confirmations = BigInt(Math.max(0, Math.floor(config.confirmations)));
  const toBlock = currentBlock > confirmations ? currentBlock - confirmations : 0n;
  const backfillBlocks = Math.max(0, Math.floor(config.backfillBlocks));
  const startMode = config.startMode.toLowerCase();
  const fromBlock =
    startMode === "latest" && backfillBlocks === 0
      ? toBlock
      : backfillBlocks > 0
        ? maxBigInt(0n, toBlock - BigInt(backfillBlocks))
        : 0n;

  return {
    currentBlock,
    fromBlock,
    toBlock,
    backfillBlocks,
    startMode: config.startMode,
  };
}

export async function resolveSalesBlockRange(config: BotConfig): Promise<SalesBlockRange> {
  const currentBlock = await getCurrentBlock(config);
  return computeSalesBlockRange(config, currentBlock);
}

export function formatBlockRangeDebug(range: SalesBlockRange): string {
  return [
    "Sales fetch block range:",
    `  current block: ${range.currentBlock.toString()}`,
    `  START_MODE: ${range.startMode}`,
    `  BACKFILL_BLOCKS: ${range.backfillBlocks}`,
    `  fromBlock: ${range.fromBlock.toString()}`,
    `  toBlock: ${range.toBlock.toString()}`,
  ].join("\n");
}

function maxBigInt(a: bigint, b: bigint): bigint {
  return a > b ? a : b;
}
