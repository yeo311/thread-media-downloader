import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DownloadMediaResponse } from "../shared/messages";
import { findPostContexts } from "./post-discovery";
import {
  mountDownloadButton,
  summarizeDownloadResult,
  type SendDownloadRequest,
} from "./download-button";

function renderPost(): ReturnType<typeof findPostContexts>[number] {
  document.body.innerHTML = `<article id="card">
    <a href="/@wcvnzr/post/post-id"><time>1h</time></a>
    <img alt="Photo" src="https://scontent.cdninstagram.com/photo.jpg">
    <div data-actions>
      ${Array.from({ length: 4 }, (_, index) => `<div><div role="button"><svg aria-label="a${index}"></svg></div></div>`).join("")}
    </div>
  </article>`;
  return findPostContexts(document)[0]!;
}

const success: DownloadMediaResponse = {
  ok: true,
  results: [{ index: 1, ok: true, downloadId: 11 }],
};

describe("summarizeDownloadResult", () => {
  it("reports success when every item downloaded", () => {
    expect(
      summarizeDownloadResult(
        { ok: true, results: [{ index: 1, ok: true, downloadId: 1 }] },
        0,
      ),
    ).toEqual({ state: "success", message: "1개 다운로드 시작됨" });
  });

  it("reports partial when some items fail", () => {
    expect(
      summarizeDownloadResult(
        {
          ok: false,
          results: [
            { index: 1, ok: true, downloadId: 1 },
            { index: 2, ok: false, error: "failed" },
          ],
        },
        0,
      ),
    ).toEqual({ state: "partial", message: "1개 다운로드, 1개 실패" });
  });

  it("counts unsupported items as failures even when the response is ok", () => {
    expect(
      summarizeDownloadResult(
        { ok: true, results: [{ index: 1, ok: true, downloadId: 1 }] },
        1,
      ),
    ).toEqual({ state: "partial", message: "1개 다운로드, 1개 실패" });
  });

  it("reports error when nothing downloaded", () => {
    expect(
      summarizeDownloadResult(
        { ok: false, results: [{ index: 1, ok: false, error: "failed" }] },
        0,
      ),
    ).toEqual({ state: "error", message: "미디어 다운로드에 실패했습니다" });
  });
});

describe("mountDownloadButton", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("appends one accessible action after the four native actions", () => {
    const context = renderPost();
    const slot = mountDownloadButton(context, vi.fn());

    expect(context.actionRow.children).toHaveLength(5);
    expect(context.actionRow.lastElementChild).toBe(slot);
    expect(slot.dataset.tmdPostId).toBe("post-id");
    const button = slot.querySelector("button")!;
    expect(button.title).toContain("1개");
    expect(button.getAttribute("aria-label")).toContain("다운로드");
  });

  it("stops card navigation and sends fresh media on click", async () => {
    const context = renderPost();
    const cardClick = vi.fn();
    context.card.addEventListener("click", cardClick);
    const send = vi.fn<SendDownloadRequest>().mockResolvedValue(success);
    const slot = mountDownloadButton(context, send);

    slot.querySelector<HTMLButtonElement>("button")!.click();
    await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());

    expect(cardClick).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith({
      type: "DOWNLOAD_MEDIA",
      username: "wcvnzr",
      postId: "post-id",
      items: [{ type: "image", url: "https://scontent.cdninstagram.com/photo.jpg" }],
    });
    expect(slot.dataset.tmdState).toBe("success");
  });

  it("renders partial and rejected request states", async () => {
    const partialContext = renderPost();
    const partial = mountDownloadButton(
      partialContext,
      vi.fn<SendDownloadRequest>().mockResolvedValue({
        ok: false,
        results: [{ index: 1, ok: false, error: "failed" }],
      }),
    );
    partial.querySelector<HTMLButtonElement>("button")!.click();
    await vi.waitFor(() => expect(partial.dataset.tmdState).toBe("error"));

    const rejectedContext = renderPost();
    const rejected = mountDownloadButton(
      rejectedContext,
      vi.fn<SendDownloadRequest>().mockRejectedValue(new Error("offline")),
    );
    rejected.querySelector<HTMLButtonElement>("button")!.click();
    await vi.waitFor(() => expect(rejected.dataset.tmdState).toBe("error"));
  });

  it("ignores another click while a request is pending", () => {
    const context = renderPost();
    const send = vi.fn<SendDownloadRequest>().mockReturnValue(new Promise(() => {}));
    const slot = mountDownloadButton(context, send);
    const button = slot.querySelector<HTMLButtonElement>("button")!;

    button.click();
    button.click();

    expect(send).toHaveBeenCalledOnce();
    expect(button.disabled).toBe(true);
    expect(slot.dataset.tmdState).toBe("loading");
  });
});
