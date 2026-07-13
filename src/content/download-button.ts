import type {
  DownloadMediaRequest,
  DownloadMediaResponse,
} from "../shared/messages";
import { extractMedia } from "./media-extractor";
import type { PostContext } from "./post-discovery";

export type SendDownloadRequest = (
  request: DownloadMediaRequest,
) => Promise<DownloadMediaResponse>;

type ButtonState = "idle" | "loading" | "success" | "partial" | "error";

const ICONS: Record<ButtonState, string> = {
  idle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m0 0 4-4m-4 4-4-4M5 18v2h14v-2"/></svg>',
  loading: '<svg class="tmd-spinner" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-8-8"/></svg>',
  success: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>',
  partial: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.5 20h19L12 3Zm0 6v5m0 3v.01"/></svg>',
  error: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg>',
};

function setState(
  slot: HTMLElement,
  button: HTMLButtonElement,
  status: HTMLElement,
  state: ButtonState,
  message: string,
): void {
  slot.dataset.tmdState = state;
  button.disabled = state === "loading";
  button.innerHTML = ICONS[state];
  button.title = message;
  button.setAttribute("aria-label", message);
  status.textContent = message;
}

function resetLater(
  slot: HTMLElement,
  button: HTMLButtonElement,
  status: HTMLElement,
  count: number,
): void {
  window.setTimeout(() => {
    if (!slot.isConnected) return;
    setState(slot, button, status, "idle", `미디어 ${count}개 다운로드`);
  }, 1_500);
}

interface DownloadSummary {
  state: "success" | "partial" | "error";
  message: string;
}

export function summarizeDownloadResult(
  response: DownloadMediaResponse,
  unsupportedCount: number,
): DownloadSummary {
  const succeeded = response.results.filter((result) => result.ok).length;
  const failed = response.results.length - succeeded + unsupportedCount;

  if (succeeded === 0) {
    return { state: "error", message: "미디어 다운로드에 실패했습니다" };
  }
  if (failed > 0 || !response.ok) {
    return {
      state: "partial",
      message: `${succeeded}개 다운로드, ${failed}개 실패`,
    };
  }
  return { state: "success", message: `${succeeded}개 다운로드 시작됨` };
}

export function mountDownloadButton(
  context: PostContext,
  send: SendDownloadRequest,
): HTMLElement {
  const initial = context.media;
  const slot = document.createElement("div");
  slot.className = "tmd-action-slot";
  slot.dataset.tmdActionSlot = "";
  slot.dataset.tmdPostId = context.postId;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "tmd-download-button";

  const status = document.createElement("span");
  status.className = "tmd-status";
  status.setAttribute("aria-live", "polite");

  setState(
    slot,
    button,
    status,
    "idle",
    `미디어 ${initial.items.length}개 다운로드`,
  );

  button.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (slot.dataset.tmdState === "loading") return;

    const extracted = extractMedia(context.card, context.postPath);
    if (extracted.items.length === 0) {
      setState(slot, button, status, "error", "다운로드할 미디어가 없습니다");
      resetLater(slot, button, status, 0);
      return;
    }

    setState(slot, button, status, "loading", "미디어 다운로드 준비 중");
    try {
      const response = await send({
        type: "DOWNLOAD_MEDIA",
        username: context.username,
        postId: context.postId,
        items: extracted.items,
      });
      if (!slot.isConnected) return;
      const summary = summarizeDownloadResult(response, extracted.unsupportedCount);
      setState(slot, button, status, summary.state, summary.message);
    } catch {
      if (!slot.isConnected) return;
      setState(slot, button, status, "error", "미디어 다운로드에 실패했습니다");
    }
    resetLater(slot, button, status, extracted.items.length);
  });

  slot.append(button, status);
  context.actionRow.append(slot);
  return slot;
}
