import { describe, expect, it } from "vitest";

import { isDownloadMediaRequest } from "./messages";

describe("isDownloadMediaRequest", () => {
  it("accepts a bounded HTTPS media request", () => {
    expect(
      isDownloadMediaRequest({
        type: "DOWNLOAD_MEDIA",
        username: "wcvnzr",
        postId: "DanSdjRGhW-",
        items: [
          { type: "video", url: "https://scontent.cdninstagram.com/video.mp4" },
        ],
      }),
    ).toBe(true);
  });

  it("rejects blob URLs", () => {
    expect(
      isDownloadMediaRequest({
        type: "DOWNLOAD_MEDIA",
        username: "u",
        postId: "p",
        items: [{ type: "video", url: "blob:https://www.threads.com/id" }],
      }),
    ).toBe(false);
  });

  it("rejects URLs outside the trusted Threads CDN allowlist", () => {
    expect(
      isDownloadMediaRequest({
        type: "DOWNLOAD_MEDIA",
        username: "u",
        postId: "p",
        items: [{ type: "image", url: "https://cdn.example/photo.jpg" }],
      }),
    ).toBe(false);
  });

  it("rejects more than 20 items", () => {
    expect(
      isDownloadMediaRequest({
        type: "DOWNLOAD_MEDIA",
        username: "u",
        postId: "p",
        items: Array.from({ length: 21 }, (_, index) => ({
          type: "image",
          url: `https://scontent.cdninstagram.com/${index}.jpg`,
        })),
      }),
    ).toBe(false);
  });
});
