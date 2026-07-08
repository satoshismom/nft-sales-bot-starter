import path from "node:path";
import sharp from "sharp";
import type { BotConfig } from "./config.js";
import { downloadCc0monImage } from "./cc0mon.js";
import { ensureTmpDir } from "./store.js";
import type { NormalizedSale, RecapStats, SweepPost } from "./types.js";

const background = "#eef0f0";
const ink = "#4a4d50";

export type RecapCardImageChoice = {
  tokenId: string;
  source: "highest-sale" | "random";
};

export async function renderSingleSaleCard(
  sale: NormalizedSale,
  config: BotConfig,
): Promise<string> {
  const tmpDir = await ensureTmpDir();
  const imagePath = await downloadCc0monImage(sale.tokenId, config);
  const outputPath = path.join(tmpDir, `sale-${sale.tokenId}-${Date.now()}.png`);
  const tokenBuffer = await sharp(imagePath)
    .resize({
      width: 1080,
      height: 1080,
      fit: "contain",
      kernel: "nearest",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: 1200,
      height: 1200,
      channels: 4,
      background,
    },
  })
    .composite([{ input: tokenBuffer, left: 60, top: 60 }])
    .png()
    .toFile(outputPath);

  return outputPath;
}

export async function renderSweepCard(sweep: SweepPost, config: BotConfig): Promise<string> {
  const tmpDir = await ensureTmpDir();
  const outputPath = path.join(tmpDir, `sweep-${sweep.txHash.slice(2, 10)}-${Date.now()}.png`);
  const visibleSales = sweep.sales.slice(0, 6);
  const columns = visibleSales.length <= 3 ? visibleSales.length : 3;
  const rows = Math.ceil(visibleSales.length / columns);
  const outerPadding = 42;
  const gap = 18;
  const cellWidth = Math.floor((1200 - outerPadding * 2 - gap * (columns - 1)) / columns);
  const cellHeight = Math.floor((630 - outerPadding * 2 - gap * (rows - 1)) / rows);

  const overlays = await Promise.all(
    visibleSales.map(async (sale, index) => {
      const imagePath = await downloadCc0monImage(sale.tokenId, config);
      const buffer = await sharp(imagePath)
        .resize({
          width: cellWidth,
          height: cellHeight,
          fit: "contain",
          kernel: "nearest",
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer();
      const column = index % columns;
      const row = Math.floor(index / columns);

      return {
        input: buffer,
        left: outerPadding + column * (cellWidth + gap),
        top: outerPadding + row * (cellHeight + gap),
      };
    }),
  );

  await sharp({
    create: {
      width: 1200,
      height: 630,
      channels: 4,
      background,
    },
  })
    .composite(overlays)
    .png()
    .toFile(outputPath);

  return outputPath;
}

export async function renderRecapCard(stats: RecapStats, config: BotConfig): Promise<string> {
  const tmpDir = await ensureTmpDir();
  const choice = chooseRecapCardImage(stats);
  const outputPath = path.join(tmpDir, `recap-${Date.now()}.png`);
  const imagePath = await downloadCc0monImage(choice.tokenId, config);
  const imageBuffer = await sharp(imagePath)
    .resize({
      width: 600,
      height: 600,
      fit: "contain",
      kernel: "nearest",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: 1200,
      height: 630,
      channels: 4,
      background,
    },
  })
    .composite([
      {
        input: imageBuffer,
        left: 300,
        top: 18,
      },
      {
        input: Buffer.from(recapTitleSvg(choice)),
        left: 52,
        top: 48,
      },
    ])
    .png()
    .toFile(outputPath);

  return outputPath;
}

export function chooseRecapCardImage(
  stats: RecapStats,
  randomTokenId: () => number = randomCc0monTokenId,
): RecapCardImageChoice {
  if (stats.highestSale) {
    return {
      tokenId: stats.highestSale.tokenId,
      source: "highest-sale",
    };
  }

  return {
    tokenId: String(randomTokenId()),
    source: "random",
  };
}

export async function renderTestCard(): Promise<string> {
  const tmpDir = await ensureTmpDir();
  const outputPath = path.join(tmpDir, `x-test-${Date.now()}.png`);

  await sharp({
    create: {
      width: 1200,
      height: 630,
      channels: 4,
      background,
    },
  })
    .composite([
      {
        input: Buffer.from(`
          <svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
            <style>
              text { fill: ${ink}; font-family: Arial, Helvetica, sans-serif; }
              .title { font-size: 58px; font-weight: 700; }
              .body { font-size: 38px; font-weight: 500; }
            </style>
            <text class="title" x="90" y="260">CC0mon Sales Bot test</text>
            <text class="body" x="90" y="330">dry-run systems online</text>
          </svg>
        `),
        left: 0,
        top: 0,
      },
    ])
    .png()
    .toFile(outputPath);

  return outputPath;
}

function recapTitleSvg(choice: RecapCardImageChoice): string {
  const detail = choice.source === "highest-sale" ? `Featured CC0mon #${choice.tokenId}` : "CC0mon";
  return `
    <svg width="360" height="150" viewBox="0 0 360 150" xmlns="http://www.w3.org/2000/svg">
      <style>
        text { fill: ${ink}; font-family: Arial, Helvetica, sans-serif; }
        .title { font-size: 42px; font-weight: 700; }
        .detail { font-size: 24px; font-weight: 500; }
      </style>
      <text class="title" x="0" y="48">CC0mon</text>
      <text class="title" x="0" y="94">Daily Recap</text>
      <text class="detail" x="0" y="134">${escapeXml(detail)}</text>
    </svg>
  `;
}

function randomCc0monTokenId(): number {
  return Math.floor(Math.random() * 10_000) + 1;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
