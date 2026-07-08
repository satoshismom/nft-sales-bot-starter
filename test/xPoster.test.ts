import { describe, expect, it } from "vitest";
import { createXPosterFromClient, formatXPostError, XPostError } from "../src/xPoster.js";

describe("X poster diagnostics", () => {
  it("logs media upload and tweet creation steps on success", async () => {
    const logs: string[] = [];
    const poster = createXPosterFromClient(
      {
        v1: {
          async uploadMedia() {
            return "media-123";
          },
        },
        v2: {
          async tweet() {
            return {
              data: {
                id: "tweet-456",
                text: "hello",
              },
            };
          },
        },
      },
      { logger: (message) => logs.push(message) },
    );

    const result = await poster.postTweetWithMedia("hello", "/tmp/test.png");

    expect(result.url).toBe("https://x.com/i/web/status/tweet-456");
    expect(logs).toEqual([
      "uploading media...",
      "media upload succeeded: media_id=media-123",
      "creating tweet...",
      "tweet created: tweet-456",
    ]);
  });

  it("reports media upload failures with status, body, and 402 hint", async () => {
    const poster = createXPosterFromClient({
      v1: {
        async uploadMedia() {
          const error = new Error("Request failed with code 402") as Error & {
            code: number;
            data: unknown;
          };
          error.code = 402;
          error.data = {
            title: "Payment Required",
            detail: "Upgrade required",
          };
          throw error;
        },
      },
      v2: {
        async tweet() {
          throw new Error("should not get here");
        },
      },
    });

    await expect(poster.postTweetWithMedia("hello", "/tmp/test.png")).rejects.toMatchObject({
      step: "media_upload",
    });

    try {
      await poster.postTweetWithMedia("hello", "/tmp/test.png");
    } catch (error) {
      const formatted = formatXPostError(error);
      expect(formatted).toContain("X post failed during step: media upload");
      expect(formatted).toContain("HTTP status code: 402");
      expect(formatted).toContain("Payment Required");
      expect(formatted).toContain("billing/plan access is required");
    }
  });

  it("reports tweet creation failures separately from media upload", async () => {
    const poster = createXPosterFromClient({
      v1: {
        async uploadMedia() {
          return "media-123";
        },
      },
      v2: {
        async tweet() {
          const error = new Error("Request failed with code 403") as Error & {
            code: number;
            data: unknown;
          };
          error.code = 403;
          error.data = {
            detail: "Forbidden",
          };
          throw error;
        },
      },
    });

    try {
      await poster.postTweetWithMedia("hello", "/tmp/test.png");
    } catch (error) {
      expect(error).toBeInstanceOf(XPostError);
      const formatted = formatXPostError(error);
      expect(formatted).toContain("X post failed during step: tweet creation");
      expect(formatted).toContain("HTTP status code: 403");
      expect(formatted).toContain("Forbidden");
    }
  });
});
