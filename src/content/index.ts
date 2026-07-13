import type {
  DownloadMediaRequest,
  DownloadMediaResponse,
} from "../shared/messages";
import {
  mountDownloadButton,
  type SendDownloadRequest,
} from "./download-button";
import { findPostContexts } from "./post-discovery";

export function scanAndMount(root: ParentNode, send: SendDownloadRequest): number {
  let mounted = 0;
  for (const context of findPostContexts(root)) {
    const existing = context.actionRow.querySelector<HTMLElement>(
      "[data-tmd-action-slot]",
    );
    if (existing?.dataset.tmdPostId === context.postId) continue;
    existing?.remove();
    mountDownloadButton(context, send);
    mounted += 1;
  }
  return mounted;
}

// Threads is a client-rendered SPA: navigating between the feed and a post
// doesn't reload the page, only calls history.pushState/replaceState (or
// pops via back/forward). Hooking those gives near-instant rescans; the
// interval below stays only as a fallback for navigations that bypass the
// History API somehow, so nothing regresses if the hooks ever miss one.
function watchRouteChanges(onChange: () => void): () => void {
  let lastUrl = location.href;
  const checkForChange = (): void => {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    onChange();
  };

  const originalPushState = history.pushState.bind(history);
  const originalReplaceState = history.replaceState.bind(history);
  history.pushState = function (...args: Parameters<History["pushState"]>) {
    originalPushState(...args);
    checkForChange();
  };
  history.replaceState = function (
    ...args: Parameters<History["replaceState"]>
  ) {
    originalReplaceState(...args);
    checkForChange();
  };
  window.addEventListener("popstate", checkForChange);
  const fallbackTimer = window.setInterval(checkForChange, 500);

  return () => {
    history.pushState = originalPushState;
    history.replaceState = originalReplaceState;
    window.removeEventListener("popstate", checkForChange);
    window.clearInterval(fallbackTimer);
  };
}

export function startThreadsMediaDownloader(
  targetDocument: Document,
  send: SendDownloadRequest,
): () => void {
  scanAndMount(targetDocument, send);
  const pending = new Set<ParentNode>();
  let frameId: number | null = null;

  const schedule = (root: ParentNode): void => {
    pending.add(root);
    if (frameId !== null) return;
    frameId = requestAnimationFrame(() => {
      frameId = null;
      for (const queuedRoot of pending) scanAndMount(queuedRoot, send);
      pending.clear();
    });
  };

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node instanceof Element) schedule(node);
      }
    }
  });
  observer.observe(targetDocument.documentElement, { childList: true, subtree: true });

  const stopWatchingRoute = watchRouteChanges(() => schedule(targetDocument));

  return () => {
    observer.disconnect();
    stopWatchingRoute();
    if (frameId !== null) cancelAnimationFrame(frameId);
    pending.clear();
  };
}

if (typeof chrome !== "undefined" && chrome.runtime?.id) {
  startThreadsMediaDownloader(document, (request) =>
    chrome.runtime.sendMessage<DownloadMediaRequest, DownloadMediaResponse>(request),
  );
}
