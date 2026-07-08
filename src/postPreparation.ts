import type { BotConfig } from "./config.js";
import { renderSingleSaleCard, renderSweepCard } from "./cards.js";
import { createCc0monNameResolver } from "./cc0mon.js";
import { formatSingleSaleTweet, formatSweepTweet } from "./tweets.js";
import type { PostCandidate } from "./types.js";

export type PreparedCandidate = {
  title: string;
  tweet: string;
  cardPath: string;
};

export type CandidateRenderers = {
  renderSingleSaleCard?: typeof renderSingleSaleCard;
  renderSweepCard?: typeof renderSweepCard;
  resolveCc0monName?: (tokenId: string) => Promise<string>;
};

export async function preparePostCandidate(
  candidate: PostCandidate,
  config: BotConfig,
  displayName: (address: string) => Promise<string>,
  renderers: CandidateRenderers = {},
): Promise<PreparedCandidate> {
  const renderSingle = renderers.renderSingleSaleCard ?? renderSingleSaleCard;
  const renderSweep = renderers.renderSweepCard ?? renderSweepCard;
  const cc0monNameResolver = renderers.resolveCc0monName
    ? null
    : createCc0monNameResolver(config);
  const resolveCc0monName =
    renderers.resolveCc0monName ?? cc0monNameResolver!.displayName;

  if (candidate.kind === "single") {
    const [seller, buyer, saleLabel] = await Promise.all([
      displayName(candidate.sale.seller),
      displayName(candidate.sale.buyer),
      resolveCc0monName(candidate.sale.tokenId),
    ]);
    const tweet = formatSingleSaleTweet(
      candidate.sale,
      seller,
      buyer,
      config.collectionUrl,
      saleLabel,
      { includeLinks: config.includeLinks },
    );
    const cardPath = await renderSingle(candidate.sale, config);
    return {
      title: `Single sale candidate ${candidate.sale.saleId}`,
      tweet,
      cardPath,
    };
  }

  const buyer = await displayName(candidate.buyer);
  const saleLabels = await Promise.all(
    candidate.sales.map((sale) => resolveCc0monName(sale.tokenId)),
  );
  const tweet = formatSweepTweet(candidate, buyer, config.collectionUrl, saleLabels, {
    includeLinks: config.includeLinks,
  });
  const cardPath = await renderSweep(candidate, config);
  return {
    title: `Sweep candidate ${candidate.txHash}`,
    tweet,
    cardPath,
  };
}
