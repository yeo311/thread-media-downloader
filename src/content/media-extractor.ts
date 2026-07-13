import { MAX_MEDIA_ITEMS, type MediaItem } from "../shared/messages";
import { POST_PATH_PATTERN } from "../shared/post-path";
import { isTrustedMediaHost } from "../shared/trusted-media-hosts";

const VIDEO_COVER_MARKERS = [
  "video_default_cover_frame",
  "video_cover",
  "/t51.71878-15/",
];

export interface ExtractedMedia {
  items: MediaItem[];
  unsupportedCount: number;
}

function httpsUrl(value: string): string | null {
  try {
    const url = new URL(value, location.origin);
    return url.protocol === "https:" && isTrustedMediaHost(url.hostname)
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function canonicalPostPath(anchor: HTMLAnchorElement): string | null {
  try {
    const path = new URL(anchor.href, location.origin).pathname;
    return POST_PATH_PATTERN.test(path) ? path.replace(/\/$/, "") : null;
  } catch {
    return null;
  }
}

function belongsToNestedPost(element: Element, postPath: string): boolean {
  const anchor = element.closest<HTMLAnchorElement>('a[href*="/post/"]');
  if (!anchor) return false;
  const path = canonicalPostPath(anchor);
  return path !== null && path !== postPath.replace(/\/$/, "");
}

function isProfileImage(image: HTMLImageElement): boolean {
  const link = image.closest<HTMLAnchorElement>("a[href]");
  if (!link) return false;
  try {
    const path = new URL(link.href, location.origin).pathname;
    return /^\/@[^/]+\/?$/.test(path);
  } catch {
    return false;
  }
}

// Video cover/poster images sit within a few wrapper divs of the <video> in
// Threads' carousel markup; capping the walk avoids scanning the whole card.
const VIDEO_PROXIMITY_DEPTH = 5;

function hasNearbyVideo(image: HTMLImageElement, card: Element): boolean {
  let ancestor = image.parentElement;
  for (
    let depth = 0;
    ancestor && ancestor !== card && depth < VIDEO_PROXIMITY_DEPTH;
    depth += 1
  ) {
    if (ancestor.querySelector("video")) return true;
    ancestor = ancestor.parentElement;
  }
  return false;
}

function isVideoCover(image: HTMLImageElement): boolean {
  const source = `${image.currentSrc || image.src} ${image.srcset}`;
  return VIDEO_COVER_MARKERS.some((marker) => source.includes(marker));
}

function isSmallUiImage(image: HTMLImageElement): boolean {
  return (
    image.naturalWidth > 0 &&
    image.naturalHeight > 0 &&
    image.naturalWidth <= 200 &&
    image.naturalHeight <= 200
  );
}

export function parseSrcset(srcset: string): string | null {
  let selected: { url: string; width: number } | null = null;
  for (const candidate of srcset.split(",")) {
    const match = candidate.trim().match(/^(\S+)\s+(\d+)w$/);
    if (!match) continue;
    const url = match[1];
    const width = Number(match[2]);
    if (url && Number.isFinite(width) && (!selected || width > selected.width)) {
      selected = { url, width };
    }
  }
  return selected?.url ?? null;
}

export function extractMedia(card: Element, postPath: string): ExtractedMedia {
  const items: MediaItem[] = [];
  const seen = new Set<string>();
  let unsupportedCount = 0;

  for (const element of card.querySelectorAll<HTMLImageElement | HTMLVideoElement>(
    "img, video",
  )) {
    if (items.length >= MAX_MEDIA_ITEMS) break;
    if (belongsToNestedPost(element, postPath)) continue;

    if (element instanceof HTMLVideoElement) {
      const rawUrl = element.currentSrc || element.src;
      const url = httpsUrl(rawUrl);
      if (!url) {
        if (rawUrl) unsupportedCount += 1;
        continue;
      }
      if (!seen.has(url)) {
        seen.add(url);
        items.push({ type: "video", url });
      }
      continue;
    }

    if (
      isProfileImage(element) ||
      isSmallUiImage(element) ||
      isVideoCover(element) ||
      hasNearbyVideo(element, card)
    ) {
      continue;
    }

    const rawUrl = parseSrcset(element.srcset) || element.currentSrc || element.src;
    const url = rawUrl ? httpsUrl(rawUrl) : null;
    if (!url || seen.has(url)) continue;
    seen.add(url);
    items.push({ type: "image", url });
  }

  return { items, unsupportedCount };
}
