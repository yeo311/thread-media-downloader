import { buildFilename } from "../shared/filename";
import type {
  DownloadMediaRequest,
  DownloadMediaResponse,
} from "../shared/messages";

export type DownloadFunction = (
  options: chrome.downloads.DownloadOptions,
) => Promise<number>;

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Download failed";
}

export async function downloadMedia(
  request: DownloadMediaRequest,
  download: DownloadFunction,
): Promise<DownloadMediaResponse> {
  const results = await Promise.all(
    request.items.map(async (item, itemIndex) => {
      const index = itemIndex + 1;
      try {
        const downloadId = await download({
          url: item.url,
          filename: buildFilename(request.username, request.postId, item, index),
          saveAs: false,
          conflictAction: "uniquify",
        });
        return { index, ok: true as const, downloadId };
      } catch (error) {
        return { index, ok: false as const, error: errorMessage(error) };
      }
    }),
  );

  return { ok: results.every((result) => result.ok), results };
}
