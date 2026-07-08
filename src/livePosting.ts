import { markCandidatePosted } from "./grouping.js";
import type { PostedStore, PostCandidate } from "./types.js";
import type { PostedTweet, XPoster } from "./xPoster.js";

export type CandidatePostResult = {
  posted: PostedStore;
  tweet: PostedTweet;
};

export async function postCandidateAndMark(
  poster: XPoster,
  posted: PostedStore,
  candidate: PostCandidate,
  tweetText: string,
  cardPath: string,
): Promise<CandidatePostResult> {
  const tweet = await poster.postTweetWithMedia(tweetText, cardPath);

  return {
    posted: markCandidatePosted(posted, candidate),
    tweet,
  };
}
