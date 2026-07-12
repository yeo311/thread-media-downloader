# Threads Media Downloader Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and verify a Chrome Manifest V3 extension that adds a native-looking download action to Threads posts and downloads every currently loaded image and MP4 through Chrome's normal download system.

**Architecture:** A statically declared content script discovers post cards from canonical timestamp links, injects one action, and extracts fresh CDN URLs at click time. A background service worker validates typed requests and starts independent `chrome.downloads` jobs, returning per-item results so the page UI can show complete or partial success.

**Tech Stack:** TypeScript 7.0.2, esbuild 0.28.1, Vitest 4.1.10, jsdom 29.1.1, `@types/chrome` 0.2.2, `@types/node` 26.1.1, sharp 0.35.3, Chrome Manifest V3, Node.js 22+

## Global Constraints

- Support only `https://www.threads.com/*`.
- Download only media currently exposed in the selected post's DOM.
- Prefer the largest image `srcset` candidate and `video.currentSrc`/`video.src` HTTPS MP4.
- Do not call private Threads APIs, intercept responses, fetch cross-origin media, read cookies, or collect telemetry.
- Use `chrome.downloads` with `saveAs: false` and `conflictAction: "uniquify"`.
- Save directly to the Chrome profile's configured download directory, without an extension-created subdirectory.
- Request only the `downloads` API permission plus the static Threads content-script match.
- Package all executable code locally; no remote code.
- Keep generated Threads CSS classes out of selectors.
- Limit a single request to 20 media items.

## Planned File Structure

- `package.json`: scripts and pinned development dependencies.
- `package-lock.json`: reproducible dependency graph.
- `tsconfig.json`: strict TypeScript settings for DOM and Chrome APIs.
- `vitest.config.ts`: jsdom test environment and test discovery.
- `manifest.json`: Manifest V3 entry points and minimal permission declaration.
- `scripts/build.mjs`: clean build, bundle content/background scripts, and copy static files.
- `scripts/generate-icons.mjs`: render the local SVG source to required PNG sizes.
- `scripts/package.mjs`: create a deterministic Web Store ZIP.
- `src/shared/messages.ts`: media/request/result contracts and request validation.
- `src/shared/filename.ts`: filename sanitation and extension inference.
- `src/content/media-extractor.ts`: DOM media classification, ordering, and deduplication.
- `src/content/post-discovery.ts`: canonical post parsing, action-row detection, and card resolution.
- `src/content/download-button.ts`: injected action and visual state machine.
- `src/content/index.ts`: scan scheduling, mutation observation, and runtime messaging.
- `src/content/content.css`: isolated action, state, focus, and accessible-status styles.
- `src/background/downloads.ts`: per-item Chrome download initiation.
- `src/background/index.ts`: validated message listener.
- `src/assets/icon.svg`: extension-owned source artwork.
- `src/**/*.test.ts`: colocated unit and DOM-fixture tests.
- `scripts/build.test.ts`: production artifact policy test.
- `README.md`: development, local install, use, and verification instructions.
- `PRIVACY.md`: Web Store-ready privacy disclosure.
- `WEB_STORE.md`: listing copy, permission rationale, and submission checklist.

---

### Task 1: Tooling, Shared Contracts, and Filenames

**Files:**
- Create: `package.json`
- Create: `package-lock.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `src/shared/messages.ts`
- Create: `src/shared/filename.ts`
- Test: `src/shared/messages.test.ts`
- Test: `src/shared/filename.test.ts`

**Interfaces:**
- Produces: `MediaType`, `MediaItem`, `DownloadMediaRequest`, `DownloadItemResult`, `DownloadMediaResponse`, `isDownloadMediaRequest(value: unknown): value is DownloadMediaRequest`.
- Produces: `buildFilename(username: string, postId: string, item: MediaItem, index: number): string`.
- Consumes: no application code.

- [ ] **Step 1: Create the pinned Node project and strict test configuration**

Create `package.json` with `type: "module"`, Node `>=22`, scripts `test`, `test:watch`, `build`, `package`, and dev dependencies pinned to the versions in the plan header. Create `tsconfig.json` with `strict`, `noUncheckedIndexedAccess`, DOM/ES2023 libs, Chrome and Node types, and `noEmit`. Configure Vitest to use jsdom and match both `src/**/*.test.ts` and `scripts/**/*.test.ts`.

Run: `npm install`

Expected: `package-lock.json` is created and `npm audit` reports no unresolved install error.

- [ ] **Step 2: Write failing contract and filename tests**

```ts
import { describe, expect, it } from "vitest";
import { isDownloadMediaRequest } from "./messages";

it("accepts a bounded HTTPS media request", () => {
  expect(isDownloadMediaRequest({
    type: "DOWNLOAD_MEDIA",
    username: "wcvnzr",
    postId: "DanSdjRGhW-",
    items: [{ type: "video", url: "https://cdn.example/video.mp4" }],
  })).toBe(true);
});

it("rejects blob URLs and more than 20 items", () => {
  expect(isDownloadMediaRequest({
    type: "DOWNLOAD_MEDIA", username: "u", postId: "p",
    items: [{ type: "video", url: "blob:https://www.threads.com/id" }],
  })).toBe(false);
  expect(isDownloadMediaRequest({
    type: "DOWNLOAD_MEDIA", username: "u", postId: "p",
    items: Array.from({ length: 21 }, (_, index) => ({
      type: "image", url: `https://cdn.example/${index}.jpg`,
    })),
  })).toBe(false);
});
```

```ts
import { expect, it } from "vitest";
import { buildFilename } from "./filename";

it("builds a sanitized indexed filename", () => {
  expect(buildFilename("wc/vnzr", "Dan:SdjRGhW-", {
    type: "image", url: "https://cdn.example/photo.webp?token=1",
  }, 1)).toBe("threads_wc_vnzr_Dan_SdjRGhW-_01.webp");
});

it("falls back to jpg and mp4 extensions", () => {
  expect(buildFilename("u", "p", { type: "image", url: "https://cdn/x" }, 2))
    .toBe("threads_u_p_02.jpg");
  expect(buildFilename("u", "p", { type: "video", url: "https://cdn/x" }, 3))
    .toBe("threads_u_p_03.mp4");
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npm test -- src/shared/messages.test.ts src/shared/filename.test.ts`

Expected: FAIL because `messages.ts` and `filename.ts` do not exist.

- [ ] **Step 4: Implement the shared contracts, validator, and filename builder**

Define the exact contracts:

```ts
export type MediaType = "image" | "video";
export interface MediaItem { type: MediaType; url: string }
export interface DownloadMediaRequest {
  type: "DOWNLOAD_MEDIA";
  username: string;
  postId: string;
  items: MediaItem[];
}
export interface DownloadItemResult {
  index: number;
  ok: boolean;
  downloadId?: number;
  error?: string;
}
export interface DownloadMediaResponse {
  ok: boolean;
  results: DownloadItemResult[];
}
```

`isDownloadMediaRequest` must reject empty/oversized item arrays, non-HTTPS URLs, unknown media types, empty usernames/post IDs, and non-object inputs. `buildFilename` must replace characters outside `[A-Za-z0-9._-]` with `_`, use a two-digit one-based index, infer known image URL extensions, and force `.mp4` for videos.

- [ ] **Step 5: Run typecheck and tests**

Run: `npx tsc --noEmit && npm test -- src/shared/messages.test.ts src/shared/filename.test.ts`

Expected: all tests PASS and TypeScript exits 0.

- [ ] **Step 6: Commit Task 1**

```bash
git add package.json package-lock.json tsconfig.json vitest.config.ts src/shared
git commit -m "chore: initialize extension project"
```

---

### Task 2: Current-DOM Media Extraction

**Files:**
- Create: `src/content/media-extractor.ts`
- Test: `src/content/media-extractor.test.ts`

**Interfaces:**
- Consumes: `MediaItem` from `src/shared/messages.ts`.
- Produces: `parseSrcset(srcset: string): string | null`.
- Produces: `extractMedia(card: Element, postPath: string): { items: MediaItem[]; unsupportedCount: number }`.

- [ ] **Step 1: Write failing tests for image quality, poster filtering, mixed ordering, and nested posts**

Build jsdom fixtures containing:

```html
<div id="card">
  <a href="/@wcvnzr/post/DanSdjRGhW-"><time>1h</time></a>
  <a href="/@wcvnzr"><img alt="profile" src="https://cdn.example/avatar.jpg"></a>
  <div class="video-tile">
    <img alt="" src="https://cdn.example/video-cover.jpg?efg=video_default_cover_frame">
    <video src="https://cdn.example/first.mp4"></video>
  </div>
  <img alt="Photo" src="https://cdn.example/small.jpg"
       srcset="https://cdn.example/480.jpg 480w, https://cdn.example/1080.jpg 1080w">
  <a href="/@quoted/post/quoted-id"><img alt="Quoted" src="https://cdn.example/quoted.jpg"></a>
</div>
```

Assert that `parseSrcset` returns the 1080w URL and `extractMedia` returns the MP4 followed by the 1080w image, excluding avatar, cover, and quoted media. Add cases for duplicate URLs, a blob-only video incrementing `unsupportedCount`, and the 20-item cap.

- [ ] **Step 2: Run the extractor test to verify it fails**

Run: `npm test -- src/content/media-extractor.test.ts`

Expected: FAIL because the extractor module does not exist.

- [ ] **Step 3: Implement DOM-ordered extraction**

Implement `parseSrcset` by splitting candidates, accepting numeric `w` descriptors, and selecting the largest. Traverse `card.querySelectorAll("img, video")` once. For each element:

- Reject media inside the closest canonical post anchor when that anchor path differs from `postPath`.
- For video, use `currentSrc || src`, count blob/empty sources as unsupported, and accept HTTPS only.
- For image, reject profile-link descendants, video-cover URL markers, images within a nearby video tile, and unsupported protocols.
- Select `srcset`, then `currentSrc`, then `src`.
- Deduplicate by the final URL while preserving DOM order.
- Stop after 20 accepted items.

Use small pure helpers (`toPath`, `isHttpsUrl`, `isProfileImage`, `isVideoCover`) so the tests can cover edge cases without duplicating traversal logic.

- [ ] **Step 4: Run extractor tests and typecheck**

Run: `npx tsc --noEmit && npm test -- src/content/media-extractor.test.ts`

Expected: all extractor tests PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add src/content/media-extractor.ts src/content/media-extractor.test.ts
git commit -m "feat: extract loaded Threads media"
```

---

### Task 3: Post and Action-Row Discovery

**Files:**
- Create: `src/content/post-discovery.ts`
- Test: `src/content/post-discovery.test.ts`

**Interfaces:**
- Produces: `PostIdentity { username: string; postId: string; postPath: string }`.
- Produces: `PostContext extends PostIdentity { card: HTMLElement; actionRow: HTMLElement }`.
- Produces: `parsePostHref(href: string): PostIdentity | null`.
- Produces: `findPostContexts(root: ParentNode): PostContext[]`.

- [ ] **Step 1: Write failing structural discovery tests**

Create a fixture helper that renders a timestamp anchor, media, and an action row whose four native children each contain `[role="button"] > svg`. Assert:

- Canonical paths parse and `/media`, query-only, profile, and malformed paths do not.
- A feed post and detail post each resolve to one context.
- A page-title link without `<time>` is ignored.
- Two post cards produce two contexts.
- A quoted timestamp that reaches the outer action row does not replace or duplicate the outer context.
- An existing `[data-tmd-action-slot]` fifth child does not stop action-row recognition.
- A post without supported media produces no context.

- [ ] **Step 2: Run the discovery test to verify it fails**

Run: `npm test -- src/content/post-discovery.test.ts`

Expected: FAIL because the discovery module does not exist.

- [ ] **Step 3: Implement minimal structural discovery**

`parsePostHref` must parse through `new URL(href, location.origin)` and accept only exact canonical paths. `findPostContexts` must:

1. Inspect canonical anchors containing a `<time>` element.
2. Walk ancestors until the document boundary.
3. At each ancestor, locate structural action rows after excluding extension-owned children.
4. Accept the smallest ancestor containing media and exactly one candidate action row.
5. Deduplicate by `actionRow`, keeping the first DOM candidate so outer posts win over embedded quotes.
6. Call `extractMedia` to suppress buttons for media-free posts.

Do not reference Threads class names or localized aria labels.

- [ ] **Step 4: Run discovery tests and typecheck**

Run: `npx tsc --noEmit && npm test -- src/content/post-discovery.test.ts`

Expected: all discovery tests PASS.

- [ ] **Step 5: Commit Task 3**

```bash
git add src/content/post-discovery.ts src/content/post-discovery.test.ts
git commit -m "feat: discover Threads post actions"
```

---

### Task 4: Download Action UI and Dynamic Feed Coordination

**Files:**
- Create: `src/content/download-button.ts`
- Create: `src/content/index.ts`
- Create: `src/content/content.css`
- Test: `src/content/download-button.test.ts`
- Test: `src/content/index.test.ts`

**Interfaces:**
- Consumes: `PostContext`, `extractMedia`, `DownloadMediaRequest`, and `DownloadMediaResponse`.
- Produces: `mountDownloadButton(context: PostContext, send: SendDownloadRequest): HTMLElement`.
- Produces: `scanAndMount(root: ParentNode, send: SendDownloadRequest): number`.
- Produces: `startThreadsMediaDownloader(document: Document, send: SendDownloadRequest): () => void`.
- `SendDownloadRequest` signature: `(request: DownloadMediaRequest) => Promise<DownloadMediaResponse>`.

- [ ] **Step 1: Write failing UI state tests**

Assert that `mountDownloadButton`:

- Appends exactly one `[data-tmd-action-slot]` after the four native actions.
- Uses a native button with `aria-label` and `title` containing the media count.
- Calls `preventDefault`/`stopPropagation`, disables during the request, and sends fresh click-time media.
- Renders success when all results succeed, partial status when some fail, and error status when messaging rejects.
- Ignores a second click while loading.

Use fake timers to verify transient success/error state returns to idle.

- [ ] **Step 2: Write failing mutation and idempotency tests**

Assert that `scanAndMount` adds one button per eligible post, does not duplicate buttons on rescans, removes stale extension UI when the same card's post ID changes, and mounts a button when a post subtree is appended after startup.

- [ ] **Step 3: Run UI tests to verify they fail**

Run: `npm test -- src/content/download-button.test.ts src/content/index.test.ts`

Expected: FAIL because the UI modules do not exist.

- [ ] **Step 4: Implement the isolated action and state machine**

Create an extension-owned wrapper and `<button type="button">` with inline SVGs for download, spinner, check, and warning states. Use `textContent` for all status copy and an `aria-live="polite"` element. Store `data-tmd-post-id` on the slot. The click flow must re-run `extractMedia`, create a typed request, await `send`, and calculate status from per-item results plus `unsupportedCount`.

`content.css` must use only `.tmd-*` and `[data-tmd-*]` selectors, `currentColor`, a 36px hit area, transparent reset styles, visible `:focus-visible`, reduced-motion support, and no global element rules.

- [ ] **Step 5: Implement scanning and observation**

`scanAndMount` uses `findPostContexts`, checks existing slots, removes stale IDs, and mounts missing actions. `startThreadsMediaDownloader` performs an initial scan, observes added subtrees, batches scans through one `requestAnimationFrame`, checks URL changes, and returns a cleanup function that disconnects the observer and cancels pending work.

The production entry point calls:

```ts
startThreadsMediaDownloader(document, (request) =>
  chrome.runtime.sendMessage<DownloadMediaRequest, DownloadMediaResponse>(request),
);
```

- [ ] **Step 6: Run UI tests, full tests, and typecheck**

Run: `npx tsc --noEmit && npm test`

Expected: all tests PASS.

- [ ] **Step 7: Commit Task 4**

```bash
git add src/content
git commit -m "feat: inject Threads download actions"
```

---

### Task 5: Background Chrome Downloads

**Files:**
- Create: `src/background/downloads.ts`
- Create: `src/background/index.ts`
- Test: `src/background/downloads.test.ts`
- Test: `src/background/index.test.ts`

**Interfaces:**
- Consumes: request/result types, validator, and `buildFilename`.
- Produces: `downloadMedia(request: DownloadMediaRequest, download: DownloadFunction): Promise<DownloadMediaResponse>`.
- `DownloadFunction` signature: `(options: chrome.downloads.DownloadOptions) => Promise<number>`.
- Produces: `isAllowedThreadsSender(sender: chrome.runtime.MessageSender): boolean`.

- [ ] **Step 1: Write failing batch-download tests**

Mock `DownloadFunction` and assert that:

- Every item is called with the expected filename, `saveAs: false`, and `conflictAction: "uniquify"`.
- A rejected second download yields one success and one failure without cancelling the first.
- Result indices remain one-based and match filenames.

- [ ] **Step 2: Write failing listener validation tests**

Mock `chrome.runtime.onMessage.addListener`, capture the listener, and assert that malformed requests and non-Threads senders receive `{ ok: false, results: [] }`, while `https://www.threads.com/...` with a valid request reaches `downloadMedia`.

- [ ] **Step 3: Run background tests to verify they fail**

Run: `npm test -- src/background/downloads.test.ts src/background/index.test.ts`

Expected: FAIL because the background modules do not exist.

- [ ] **Step 4: Implement independent download initiation**

Map items to independent async calls. For each item, build the filename and call:

```ts
download({
  url: item.url,
  filename,
  saveAs: false,
  conflictAction: "uniquify",
});
```

Catch each call separately and return a normalized message without exposing signed URLs.

- [ ] **Step 5: Implement the async message listener**

Accept senders only when `sender.url` parses to HTTPS with hostname `www.threads.com`. Validate the request before starting downloads. Return `true` from the listener and resolve the response asynchronously through `sendResponse`, catching unexpected failures as `{ ok: false, results: [] }`.

- [ ] **Step 6: Run background tests, full tests, and typecheck**

Run: `npx tsc --noEmit && npm test`

Expected: all tests PASS.

- [ ] **Step 7: Commit Task 5**

```bash
git add src/background src/shared
git commit -m "feat: download media with Chrome API"
```

---

### Task 6: Manifest, Build, Icons, Packaging, and Store Documentation

**Files:**
- Create: `manifest.json`
- Create: `scripts/build.mjs`
- Create: `scripts/generate-icons.mjs`
- Create: `scripts/package.mjs`
- Create: `src/assets/icon.svg`
- Create: `README.md`
- Create: `PRIVACY.md`
- Create: `WEB_STORE.md`
- Modify: `package.json`
- Test: `scripts/build.test.ts`

**Interfaces:**
- Consumes: `src/content/index.ts`, `src/background/index.ts`, and `src/content/content.css`.
- Produces: `dist/manifest.json`, `dist/content.js`, `dist/background.js`, `dist/content.css`, PNG icons at 16/32/48/128, and `release/threads-media-downloader-0.1.0.zip`.

- [ ] **Step 1: Write a failing production-artifact test**

The test runs `npm run build` in a child process and asserts:

- `dist/manifest.json` declares Manifest V3, `downloads`, `background.js`, and only the Threads content-script match.
- `dist/content.js` and `dist/background.js` exist and contain no `http://`, dynamic remote imports, `eval(`, or Threads generated class selectors.
- All four PNG icons exist and have non-zero sizes.
- No source map is shipped.

- [ ] **Step 2: Run the artifact test to verify it fails**

Run: `npm test -- scripts/build.test.ts`

Expected: FAIL because the manifest/build scripts do not exist.

- [ ] **Step 3: Implement the Manifest V3 production build**

Create a `0.1.0` manifest with:

```json
{
  "manifest_version": 3,
  "name": "Threads Media Downloader",
  "version": "0.1.0",
  "description": "Download images and videos from individual Threads posts.",
  "permissions": ["downloads"],
  "background": { "service_worker": "background.js", "type": "module" },
  "content_scripts": [{
    "matches": ["https://www.threads.com/*"],
    "js": ["content.js"],
    "css": ["content.css"],
    "run_at": "document_idle"
  }]
}
```

Add icon entries for 16/32/48/128. `build.mjs` removes and recreates `dist`, runs esbuild for the content IIFE and background ESM bundles with production minification, copies static CSS/manifest, and invokes icon generation. The local SVG depicts a white download arrow and tray on a dark circular background without copying Threads branding. `generate-icons.mjs` uses sharp to render exact PNG sizes.

- [ ] **Step 4: Implement deterministic ZIP packaging**

`package.mjs` runs the build, recreates `release`, and calls the system `zip` command from inside `dist` with sorted file paths so the archive contains files at its root. Verify the archive name is `threads-media-downloader-0.1.0.zip`.

- [ ] **Step 5: Write user, privacy, and store documentation**

`README.md` must include prerequisites, `npm install`, test/build/package commands, unpacked installation at `chrome://extensions`, use, known limits, and the manual test matrix. `PRIVACY.md` must state no collection, sale, transmission, analytics, cookies, or account-token access. `WEB_STORE.md` must include concise and detailed descriptions, single-purpose statement, `downloads` permission rationale, host-match rationale, screenshot list, privacy disclosure, and submission checklist.

- [ ] **Step 6: Run build tests, package, inspect archive, and run all tests**

Run:

```bash
npm test
npm run build
npm run package
unzip -l release/threads-media-downloader-0.1.0.zip
npx tsc --noEmit
```

Expected: all tests PASS; build and package exit 0; archive contains manifest, two bundles, CSS, and four icons at archive root; TypeScript exits 0.

- [ ] **Step 7: Commit Task 6**

```bash
git add manifest.json scripts src/assets README.md PRIVACY.md WEB_STORE.md package.json package-lock.json
git commit -m "build: package Chrome extension"
```

---

### Task 7: Live Threads Verification and Release Readiness

**Files:**
- Create: `docs/manual-verification.md`
- Modify: application/test files only if live verification exposes a reproducible defect.

**Interfaces:**
- Consumes: the production `dist/` extension and the acceptance criteria.
- Produces: a timestamped verification record with evidence for every tested scenario.

- [ ] **Step 1: Run the clean automated verification baseline**

Run:

```bash
npm ci
npm test
npx tsc --noEmit
npm run build
npm run package
git status --short
```

Expected: all commands exit 0; only the planned verification document may be untracked or modified.

- [ ] **Step 2: Load the unpacked production extension in Chrome**

Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select the absolute `dist/` directory. Confirm the extension card reports version `0.1.0` with no manifest or service-worker errors.

- [ ] **Step 3: Verify the live Threads feed**

On `https://www.threads.com/`, record PASS/FAIL for:

- One download action appears after share on image-only, video-only, and mixed-media posts.
- No duplicate action appears after rescanning or scrolling.
- Infinite-scroll posts receive actions.
- Clicking the sample mixed post starts one MP4 and one image download with indexed names in Chrome's configured download directory.
- Profile images and video cover frames are not downloaded.
- Button loading and success state appear without opening or liking the post.

- [ ] **Step 4: Verify the live individual post page and SPA navigation**

On `https://www.threads.com/@wcvnzr/post/DanSdjRGhW-`, record PASS/FAIL for one action on the main post, successful two-item download, no action-row layout break, and no duplicate after navigating feed → post → back without a reload.

- [ ] **Step 5: Apply TDD to any reproducible live defect**

For each defect, first add the smallest failing DOM fixture or unit test, run it to observe FAIL, implement the minimal fix, and run the focused test followed by the full suite. Do not patch selectors from copied generated Threads class names.

- [ ] **Step 6: Write the verification record**

Create `docs/manual-verification.md` with date, Chrome version, extension version/commit, automated command results, scenario table, downloaded filename examples, known unsupported cases, and any fixed defects linked to their regression tests. Do not include signed media URLs, usernames other than the public sample, cookies, or account information.

- [ ] **Step 7: Run final release verification and commit**

Run:

```bash
npm test
npx tsc --noEmit
npm run build
npm run package
git diff --check
git status --short
```

Expected: tests, typecheck, build, package, and whitespace check all exit 0; only the verification document and intentional fixes are pending.

```bash
git add docs/manual-verification.md src scripts manifest.json
git commit -m "test: verify extension on live Threads"
```

---

## Final Review Checklist

- Every design-spec goal maps to a task and acceptance check.
- No task depends on private Threads APIs or generated CSS classes.
- All DOM behavior has a failing-test-first step.
- Background validation and partial failures are independently tested.
- The production artifact and Web Store ZIP are inspected automatically.
- Live verification covers feed, detail page, mixed media, infinite scroll, SPA navigation, and download filenames.
- The final worktree is clean and every commit represents an independently testable deliverable.
