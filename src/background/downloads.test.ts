import { describe, expect, it, vi } from "vitest";

import type { DownloadMediaRequest } from "../shared/messages";
import { downloadMedia, type DownloadFunction } from "./downloads";

const request: DownloadMediaRequest = {
  type: "DOWNLOAD_MEDIA",
  username: "wcvnzr",
  postId: "post-id",
  items: [
    { type: "video", url: "https://cdn.example/video.mp4" },
    { type: "image", url: "https://cdn.example/photo.webp?token=1" },
  ],
};

describe("downloadMedia", () => {
  it("starts each item with Chrome defaults and indexed filenames", async () => {
    const download = vi
      .fn<DownloadFunction>()
      .mockResolvedValueOnce(101)
      .mockResolvedValueOnce(102);

    const response = await downloadMedia(request, download);

    expect(download).toHaveBeenNthCalledWith(1, {
      url: "https://cdn.example/video.mp4",
      filename: "threads_wcvnzr_post-id_01.mp4",
      saveAs: false,
      conflictAction: "uniquify",
    });
    expect(download).toHaveBeenNthCalledWith(2, {
      url: "https://cdn.example/photo.webp?token=1",
      filename: "threads_wcvnzr_post-id_02.webp",
      saveAs: false,
      conflictAction: "uniquify",
    });
    expect(response).toEqual({
      ok: true,
      results: [
        { index: 1, ok: true, downloadId: 101 },
        { index: 2, ok: true, downloadId: 102 },
      ],
    });
  });

  it("preserves successes when another item fails", async () => {
    const download = vi
      .fn<DownloadFunction>()
      .mockResolvedValueOnce(101)
      .mockRejectedValueOnce(new Error("expired"));

    const response = await downloadMedia(request, download);

    expect(response.ok).toBe(false);
    expect(response.results[0]).toEqual({ index: 1, ok: true, downloadId: 101 });
    expect(response.results[1]).toEqual({ index: 2, ok: false, error: "expired" });
  });
});
