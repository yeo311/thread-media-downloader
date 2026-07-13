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

export function startThreadsMediaDownloader(
  targetDocument: Document,
  send: SendDownloadRequest,
): () => void {
  scanAndMount(targetDocument, send);
  const pending = new Set<ParentNode>();
  let frameId: number | null = null;
  let lastUrl = location.href;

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

  const routeTimer = window.setInterval(() => {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    schedule(targetDocument);
  }, 500);

  return () => {
    observer.disconnect();
    window.clearInterval(routeTimer);
    if (frameId !== null) cancelAnimationFrame(frameId);
    pending.clear();
  };
}

if (typeof chrome !== "undefined" && chrome.runtime?.id) {
  startThreadsMediaDownloader(document, (request) =>
    chrome.runtime.sendMessage<DownloadMediaRequest, DownloadMediaResponse>(request),
  );
}
