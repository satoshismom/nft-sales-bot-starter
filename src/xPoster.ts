import { TwitterApi } from "twitter-api-v2";
import type { BotConfig } from "./config.js";
import { assertXCredentials } from "./config.js";

export type XPostStep = "media_upload" | "tweet_create";

export type PostedTweet = {
  id: string;
  url: string;
  text: string;
};

export type XPoster = {
  postTweetWithMedia(text: string, mediaPath: string): Promise<PostedTweet>;
};

export type XPosterOptions = {
  logger?: (message: string) => void;
};

type TwitterLikeClient = {
  v1: {
    uploadMedia(mediaPath: string): Promise<string>;
  };
  v2: {
    tweet(payload: {
      text: string;
      media: {
        media_ids: [string];
      };
    }): Promise<{
      data: {
        id: string;
        text: string;
      };
    }>;
  };
};

export class XPostError extends Error {
  constructor(
    public readonly step: XPostStep,
    public readonly cause: unknown,
  ) {
    super(`X posting failed during ${formatStep(step)}: ${extractErrorMessage(cause)}`);
    this.name = "XPostError";
  }
}

export function createXPoster(config: BotConfig, options: XPosterOptions = {}): XPoster {
  assertXCredentials(config);

  const client = new TwitterApi({
    appKey: config.xApiKey!,
    appSecret: config.xApiSecret!,
    accessToken: config.xAccessToken!,
    accessSecret: config.xAccessSecret!,
  });

  return createXPosterFromClient(client, options);
}

export function createXPosterFromClient(
  client: TwitterLikeClient,
  options: XPosterOptions = {},
): XPoster {
  const logger = options.logger;

  return {
    async postTweetWithMedia(text: string, mediaPath: string): Promise<PostedTweet> {
      logger?.("uploading media...");
      const mediaId = await runXStep("media_upload", () => client.v1.uploadMedia(mediaPath));
      logger?.(`media upload succeeded: media_id=${mediaId}`);

      logger?.("creating tweet...");
      const result = await runXStep("tweet_create", () =>
        client.v2.tweet({
          text,
          media: {
            media_ids: [mediaId],
          },
        }),
      );
      const id = result.data.id;
      logger?.(`tweet created: ${id}`);

      return {
        id,
        url: `https://x.com/i/web/status/${id}`,
        text: result.data.text,
      };
    },
  };
}

export function formatXPostError(error: unknown): string {
  const xPostError =
    error instanceof XPostError ? error : new XPostError("tweet_create", error);
  const cause = xPostError.cause;
  const statusCode = extractStatusCode(cause);
  const apiBody = extractApiBody(cause);
  const lines = [
    `X post failed during step: ${formatStep(xPostError.step)}`,
    `Message: ${extractErrorMessage(cause)}`,
    `HTTP status code: ${statusCode ?? "unknown"}`,
  ];

  if (apiBody) {
    lines.push(`X API error body: ${apiBody}`);
  }

  if (statusCode === 402) {
    lines.push(
      "Hint: HTTP 402 from X usually means the app/account plan does not have access to that endpoint, or billing/plan access is required.",
    );
  }

  return lines.join("\n");
}

async function runXStep<T>(step: XPostStep, action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    throw new XPostError(step, error);
  }
}

function formatStep(step: XPostStep): string {
  return step === "media_upload" ? "media upload" : "tweet creation";
}

function extractStatusCode(error: unknown): number | undefined {
  const value = error as {
    code?: unknown;
    status?: unknown;
    statusCode?: unknown;
    response?: {
      status?: unknown;
      statusCode?: unknown;
    };
  };
  const candidates = [
    value?.code,
    value?.status,
    value?.statusCode,
    value?.response?.status,
    value?.response?.statusCode,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "number") {
      return candidate;
    }

    if (typeof candidate === "string" && /^\d+$/.test(candidate)) {
      return Number(candidate);
    }
  }

  return undefined;
}

function extractApiBody(error: unknown): string | undefined {
  const value = error as {
    data?: unknown;
    errors?: unknown;
    error?: unknown;
    response?: {
      data?: unknown;
      body?: unknown;
    };
    rawContent?: unknown;
  };
  const body =
    value?.data ??
    value?.response?.data ??
    value?.response?.body ??
    value?.errors ??
    value?.error ??
    value?.rawContent;

  if (body === undefined || body === null) {
    return undefined;
  }

  if (typeof body === "string") {
    return body;
  }

  return JSON.stringify(body);
}

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  return "Unknown X API error";
}
