import {
  isDownloadMediaRequest,
  type DownloadMediaResponse,
} from "../shared/messages";
import { downloadMedia, type DownloadFunction } from "./downloads";

export type BackgroundMessageListener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: DownloadMediaResponse) => void,
) => boolean;

export function isAllowedThreadsSender(
  sender: chrome.runtime.MessageSender,
): boolean {
  if (!sender.url) return false;
  try {
    const url = new URL(sender.url);
    return url.protocol === "https:" && url.hostname === "www.threads.com";
  } catch {
    return false;
  }
}

export function createMessageListener(
  download: DownloadFunction,
): BackgroundMessageListener {
  return (message, sender, sendResponse) => {
    if (!isAllowedThreadsSender(sender) || !isDownloadMediaRequest(message)) {
      sendResponse({ ok: false, results: [] });
      return false;
    }

    void downloadMedia(message, download)
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false, results: [] }));
    return true;
  };
}

if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener(
    createMessageListener((options) => chrome.downloads.download(options)),
  );
}
