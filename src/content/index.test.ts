import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SendDownloadRequest } from "./download-button";
import { scanAndMount, startThreadsMediaDownloader } from "./index";

function post(postId: string): string {
  return `<article>
    <a href="/@user/post/${postId}"><time>1h</time></a>
    <img alt="Photo" src="https://scontent.cdninstagram.com/${postId}.jpg">
    <div data-actions>
      ${Array.from({ length: 4 }, (_, index) => `<div><div role="button"><svg aria-label="a${index}"></svg></div></div>`).join("")}
    </div>
  </article>`;
}

const send = vi.fn<SendDownloadRequest>();

describe("content coordination", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    send.mockReset();
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
      window.setTimeout(() => callback(0), 0),
    );
    vi.stubGlobal("cancelAnimationFrame", (id: number) => window.clearTimeout(id));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    history.replaceState(null, "", "/");
  });

  it("mounts idempotently", () => {
    document.body.innerHTML = post("one");

    expect(scanAndMount(document, send)).toBe(1);
    expect(scanAndMount(document, send)).toBe(0);
    expect(document.querySelectorAll("[data-tmd-action-slot]")).toHaveLength(1);
  });

  it("replaces stale UI when a virtualized card changes post ID", () => {
    document.body.innerHTML = post("one");
    scanAndMount(document, send);
    document.querySelector("a")!.setAttribute("href", "/@user/post/two");
    document.querySelector("img")!.setAttribute(
      "src",
      "https://scontent.cdninstagram.com/two.jpg",
    );

    expect(scanAndMount(document, send)).toBe(1);
    const slots = document.querySelectorAll<HTMLElement>("[data-tmd-action-slot]");
    expect(slots).toHaveLength(1);
    expect(slots[0]?.dataset.tmdPostId).toBe("two");
  });

  it("mounts posts appended after startup", async () => {
    const stop = startThreadsMediaDownloader(document, send);
    document.body.insertAdjacentHTML("beforeend", post("later"));

    await Promise.resolve();
    vi.runOnlyPendingTimers();

    expect(document.querySelectorAll("[data-tmd-action-slot]")).toHaveLength(1);
    stop();
  });

  it("rescans attribute-only card swaps on SPA navigation via pushState", async () => {
    document.body.innerHTML = post("one");
    const stop = startThreadsMediaDownloader(document, send);
    expect(document.querySelectorAll("[data-tmd-action-slot]")).toHaveLength(1);

    // Threads can swap a virtualized card's content in place (no nodes
    // added/removed), which the childList MutationObserver never sees.
    document.querySelector("a")!.setAttribute("href", "/@user/post/two");
    document.querySelector("img")!.setAttribute(
      "src",
      "https://scontent.cdninstagram.com/two.jpg",
    );
    history.pushState({}, "", "/@user/post/two");

    await Promise.resolve();
    vi.runOnlyPendingTimers();

    const slots = document.querySelectorAll<HTMLElement>("[data-tmd-action-slot]");
    expect(slots).toHaveLength(1);
    expect(slots[0]?.dataset.tmdPostId).toBe("two");
    stop();
  });
});
