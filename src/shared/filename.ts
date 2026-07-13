import type { MediaItem } from "./messages";

const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif"]);

function sanitizePart(value: string): string {
  return value.replace(/[^A-Za-z0-9._-]/g, "_") || "unknown";
}

function imageExtension(url: string): string {
  try {
    const match = new URL(url).pathname.match(/\.([A-Za-z0-9]+)$/);
    const extension = match?.[1]?.toLowerCase();
    return extension && IMAGE_EXTENSIONS.has(extension) ? extension : "jpg";
  } catch {
    return "jpg";
  }
}

export function buildFilename(
  username: string,
  postId: string,
  item: MediaItem,
  index: number,
): string {
  const extension = item.type === "video" ? "mp4" : imageExtension(item.url);
  return `threads_${sanitizePart(username)}_${sanitizePart(postId)}_${String(index).padStart(2, "0")}.${extension}`;
}
