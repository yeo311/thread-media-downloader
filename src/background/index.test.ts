import { afterEach, describe, expect, it, vi } from "vitest";

import type { DownloadMediaRequest } from "../shared/messages";

const validRequest: DownloadMediaRequest = {
  type: "DOWNLOAD_MEDIA",
  username: "user",
  postId: "post",
  items: [{ type: "image", url: "https://scontent.cdninstagram.com/photo.jpg" }],
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("background message listener", () => {
  it("rejects malformed messages and non-Threads senders", async () => {
    const addListener = vi.fn();
    vi.stubGlobal("chrome", {
      runtime: { onMessage: { addListener } },
      downloads: { download: vi.fn() },
    });
    const { createMessageListener } = await import("./index");
    const listener = createMessageListener(vi.fn());
    const respond = vi.fn();

    expect(listener({}, { url: "https://www.threads.com/" }, respond)).toBe(false);
    expect(listener(validRequest, { url: "https://example.com/" }, respond)).toBe(false);
    expect(respond).toHaveBeenCalledTimes(2);
    expect(respond).toHaveBeenLastCalledWith({ ok: false, results: [] });
  });

  it("downloads a valid request from www.threads.com", async () => {
    const addListener = vi.fn();
    vi.stubGlobal("chrome", {
      runtime: { onMessage: { addListener } },
      downloads: { download: vi.fn() },
    });
    const { createMessageListener } = await import("./index");
    const download = vi.fn().mockResolvedValue(55);
    const listener = createMessageListener(download);
    const respond = vi.fn();

    expect(listener(validRequest, { url: "https://www.threads.com/post" }, respond)).toBe(true);
    await vi.waitFor(() => expect(respond).toHaveBeenCalledOnce());
    expect(respond).toHaveBeenCalledWith({
      ok: true,
      results: [{ index: 1, ok: true, downloadId: 55 }],
    });
  });
});
