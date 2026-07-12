export type MediaType = "image" | "video";

export interface MediaItem {
  type: MediaType;
  url: string;
}

export interface DownloadMediaRequest {
  type: "DOWNLOAD_MEDIA";
  username: string;
  postId: string;
  items: MediaItem[];
}

export interface DownloadItemResult {
  index: number;
  ok: boolean;
  downloadId?: number;
  error?: string;
}

export interface DownloadMediaResponse {
  ok: boolean;
  results: DownloadItemResult[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isHttpsUrl = (value: unknown): value is string => {
  if (typeof value !== "string") return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

export function isDownloadMediaRequest(
  value: unknown,
): value is DownloadMediaRequest {
  if (!isObject(value)) return false;
  if (value.type !== "DOWNLOAD_MEDIA") return false;
  if (typeof value.username !== "string" || value.username.length === 0) {
    return false;
  }
  if (typeof value.postId !== "string" || value.postId.length === 0) {
    return false;
  }
  if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > 20) {
    return false;
  }

  return value.items.every(
    (item) =>
      isObject(item) &&
      (item.type === "image" || item.type === "video") &&
      isHttpsUrl(item.url),
  );
}
