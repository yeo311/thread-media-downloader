import { extractMedia } from "./media-extractor";

const POST_PATH_PATTERN = /^\/@([^/]+)\/post\/([^/?#]+)\/?$/;

export interface PostIdentity {
  username: string;
  postId: string;
  postPath: string;
}

export interface PostContext extends PostIdentity {
  card: HTMLElement;
  actionRow: HTMLElement;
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

function isActionRow(element: HTMLElement): boolean {
  const nativeChildren = Array.from(element.children).filter(
    (child) => !child.hasAttribute("data-tmd-action-slot"),
  );
  return (
    nativeChildren.length === 4 &&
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
  let ancestor = anchor.parentElement;
  while (ancestor && ancestor !== document.body.parentElement) {
    if (ancestor.querySelector("img, video")) {
      const actionRows = actionRowsWithin(ancestor);
      if (actionRows.length === 1) {
        const extracted = extractMedia(ancestor, identity.postPath);
        if (extracted.items.length > 0) {
          return {
            ...identity,
            card: ancestor,
            actionRow: actionRows[0]!,
          };
        }
      }
    }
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
