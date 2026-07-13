import { POST_PATH_PATTERN } from "../shared/post-path";
import { extractMedia, type ExtractedMedia } from "./media-extractor";

export interface PostIdentity {
  username: string;
  postId: string;
  postPath: string;
}

export interface PostContext extends PostIdentity {
  card: HTMLElement;
  actionRow: HTMLElement;
  media: ExtractedMedia;
}

export function parsePostHref(href: string): PostIdentity | null {
  try {
    const path = new URL(href, location.origin).pathname;
    const match = path.match(POST_PATH_PATTERN);
    if (!match?.[1] || !match[2]) return null;
    return {
      username: decodeURIComponent(match[1]),
      postId: decodeURIComponent(match[2]),
      postPath: path.replace(/\/$/, ""),
    };
  } catch {
    return null;
  }
}

// Threads' post action bar is the 4 native controls: like, reply, repost, share.
// Each renders as a clickable `role="button"` wrapper around an icon `<svg>`.
const NATIVE_ACTION_COUNT = 4;

function isActionRow(element: HTMLElement): boolean {
  const nativeChildren = Array.from(element.children).filter(
    (child) => !child.hasAttribute("data-tmd-action-slot"),
  );
  return (
    nativeChildren.length === NATIVE_ACTION_COUNT &&
    nativeChildren.every(
      (child) =>
        child.querySelector('[role="button"]') !== null &&
        child.querySelector("svg") !== null,
    )
  );
}

function actionRowsWithin(element: HTMLElement): HTMLElement[] {
  const candidates = [
    ...(element.matches("div") ? [element] : []),
    ...element.querySelectorAll<HTMLElement>("div"),
  ];
  return candidates.filter(isActionRow);
}

function resolveContext(
  anchor: HTMLAnchorElement,
  identity: PostIdentity,
): PostContext | null {
  // Walk up from the timestamp link toward the smallest ancestor that has
  // exactly one action row. A larger ancestor's action-row count is always
  // >= a smaller one's, so the count only ever grows as we climb — we scan
  // each level's *new* children only (instead of re-scanning the whole
  // subtree every level) and bail out the moment the count exceeds one,
  // since it can never come back down to one on the way up.
  const actionRows: HTMLElement[] = [];
  let scannedChild: Element | null = null;
  let ancestor = anchor.parentElement;

  while (ancestor && ancestor !== document.body.parentElement) {
    if (ancestor.matches("div") && isActionRow(ancestor)) {
      actionRows.push(ancestor);
    }
    for (const child of ancestor.children) {
      if (child === scannedChild) continue;
      actionRows.push(...actionRowsWithin(child as HTMLElement));
    }
    if (actionRows.length > 1) return null;

    if (actionRows.length === 1 && ancestor.querySelector("img, video")) {
      const extracted = extractMedia(ancestor, identity.postPath);
      if (extracted.items.length > 0) {
        return {
          ...identity,
          card: ancestor,
          actionRow: actionRows[0]!,
          media: extracted,
        };
      }
    }

    scannedChild = ancestor;
    ancestor = ancestor.parentElement;
  }
  return null;
}

export function findPostContexts(root: ParentNode): PostContext[] {
  const contexts: PostContext[] = [];
  const seenRows = new Set<HTMLElement>();
  const anchors = root.querySelectorAll<HTMLAnchorElement>('a[href*="/post/"]');

  for (const anchor of anchors) {
    if (!anchor.querySelector("time")) continue;
    const identity = parsePostHref(anchor.getAttribute("href") ?? "");
    if (!identity) continue;
    const context = resolveContext(anchor, identity);
    if (!context || seenRows.has(context.actionRow)) continue;
    seenRows.add(context.actionRow);
    contexts.push(context);
  }

  return contexts;
}
