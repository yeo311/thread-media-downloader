# Threads Media Downloader Design

## Summary

Build a Chrome Manifest V3 extension that adds a native-looking download action to media posts on `https://www.threads.com/`. Clicking the action downloads every image and video currently loaded for that post through Chrome's normal download system.

The first release is an unpacked local MVP, but its permissions, packaging, data handling, and code structure must also be suitable for later Chrome Web Store submission.

## Goals

- Support the Threads home/feed surfaces and individual post pages.
- Add a download action beside the existing post action row without disrupting Threads interactions.
- Download all currently loaded images and videos that belong to the selected post.
- Select the largest image candidate exposed by the page and the current playable HTTP(S) video source.
- Save files directly to the user's configured Chrome download directory without a save dialog.
- Work across infinite scrolling, virtualized feed nodes, and client-side route changes.
- Use minimal extension permissions and keep all processing on the user's device.

## Non-goals

- Recovering original assets that Threads does not expose in the current DOM.
- Calling or reverse-engineering private Threads GraphQL APIs.
- Intercepting authenticated network responses.
- Converting or merging blob, HLS, or DASH streams.
- Downloading media that has not been loaded into the selected post card.
- Bulk-downloading an entire feed or account.
- Downloading media from an embedded quoted post when the user clicks the outer post's action.
- Sending analytics, account data, post contents, or media URLs to an external service.

## Observed Threads Structure

Inspection of the live Threads feed and the sample post page showed:

- Canonical post links use `/@<username>/post/<post-id>`.
- Images expose CDN candidates through `src`, `currentSrc`, and frequently `srcset`.
- Videos expose a signed CDN MP4 URL through `video.currentSrc` or `video.src`.
- A mixed video/image carousel keeps the loaded video and image in the same post subtree.
- Video cover frames appear as separate image elements and must not be downloaded as photos.
- Profile images share the post subtree and must be excluded.
- The action row contains four structural actions: like, reply, repost, and share.
- Feed cards are dynamically inserted and may be virtualized or reused.
- Open Graph metadata contains only a representative image and cannot describe a complete mixed carousel.

Threads uses generated CSS class names, so class names are not a supported selector contract.

## Technical Architecture

### Manifest V3 package

The extension contains:

- A statically declared content script for `https://www.threads.com/*`.
- A background service worker that owns the `chrome.downloads` API.
- Extension-owned CSS and inline SVG icons packaged locally.
- No remotely hosted executable code.

The only extension API permission required for the first release is `downloads`. The Threads match pattern is limited to `https://www.threads.com/*`. CDN host permissions are not requested because downloads are initiated by `chrome.downloads`, not by cross-origin content-script `fetch` calls.

### Source organization

Use TypeScript with small modules and explicit interfaces:

- `src/content/post-discovery.ts`: finds and tracks post cards.
- `src/content/media-extractor.ts`: classifies and orders media.
- `src/content/download-button.ts`: creates the UI and renders state.
- `src/content/index.ts`: coordinates initial scanning and DOM observation.
- `src/background/downloads.ts`: validates and starts downloads.
- `src/background/index.ts`: handles extension messages.
- `src/shared/messages.ts`: request and response contracts.
- `src/shared/filename.ts`: filename sanitization and extension selection.

esbuild produces a deterministic `dist/` directory for unpacked installation and Web Store ZIP packaging. Vitest and jsdom provide unit and DOM-fixture testing.

## Post Discovery

1. Find anchors whose path matches `^/@[^/]+/post/[^/?#]+/?$`.
2. Extract and validate the username and post ID.
3. Ascend from the canonical post link to the smallest container that contains:
   - media (`img` or `video`), and
   - a four-action post action row.
4. Identify the action row structurally: a compact container with four sibling action wrappers, each containing one interactive element and an SVG icon. Accessible labels may be used as supporting evidence but not as the only selector because the UI is localized.
5. Deduplicate candidates by the resolved action row and post ID.
6. Ignore canonical links inside embedded quote cards when they resolve to the outer post's action row.
7. Mark injected UI with extension-specific `data-tmd-*` attributes.

The feed's `data-virtualized` attribute is a useful hint but not a required selector.

### Dynamic content

A `MutationObserver` watches the main document for added subtrees. Added nodes are queued and processed once per animation frame. The scanner does not repeatedly traverse the full document.

Virtualized nodes may be reused for a different post. Therefore, a processed DOM node is not permanently trusted: its stored post ID is compared with the current canonical link, and stale extension UI is removed and rebuilt when the IDs differ.

Client-side route changes are handled by the same mutation pipeline plus a lightweight URL-change check. No page reload is required.

## Media Extraction

Extraction happens at click time so that the extension uses the freshest signed CDN URLs.

### Videos

- Prefer `video.currentSrc`, then `video.src`.
- Accept only `https:` URLs.
- Treat `blob:` and empty sources as unsupported rather than downloading a broken file.
- Emit one `video` item per unique resolved URL.

### Images

- Parse `srcset` and choose the candidate with the largest numeric width descriptor.
- Fall back to `currentSrc`, then `src`.
- Accept only `https:` URLs.
- Exclude images located in profile/avatar controls.
- Exclude cover-frame images associated with a video tile.
- Exclude small UI images and icons using semantic ancestry first and natural dimensions only as a secondary signal.
- Keep actual photo elements even when their accessible description is unavailable.

### Ordering and deduplication

Candidate images and videos are traversed in DOM order. After filtering video posters, the remaining media order matches the visible carousel order. Duplicate resolved URLs are removed while retaining the first occurrence.

Only media belonging to the selected post is returned. Media under a nested quote-card boundary is excluded.

The extractor returns at most 20 items as a defensive limit. A post with no supported media receives no download button; if its media disappears after injection, clicking reports that nothing is currently available.

## User Interface

The extension adds one download action after Threads' share action.

- The icon is a local inline SVG using `currentColor`.
- Hit area, spacing, hover background, and focus outline follow the existing action row dimensions.
- The button is keyboard accessible and uses a localized `aria-label` and tooltip such as `미디어 2개 다운로드`.
- The click handler calls `preventDefault()` and `stopPropagation()` so it never opens the post or activates the surrounding card.
- No popup or options page is included in the first release.

Button states:

- `idle`: normal download icon.
- `loading`: disabled action with a small spinner.
- `success`: temporary check icon and a result tooltip, then return to idle.
- `partial`: warning state with a tooltip such as `2개 중 1개 다운로드 실패`.
- `error`: temporary error icon with a concise tooltip, then return to idle.

Status text is exposed through an extension-owned `aria-live="polite"` region without altering the Threads post text.

## Download Flow

1. The user clicks the injected action.
2. The content script extracts the post ID, username, and supported media.
3. It sends a typed `DOWNLOAD_MEDIA` message to the background service worker.
4. The service worker verifies:
   - the sender is a `threads.com` page,
   - the request contains 1-20 items,
   - every URL uses HTTPS,
   - every item type is `image` or `video`.
5. The service worker constructs sanitized filenames and starts downloads with:
   - `saveAs: false`,
   - `conflictAction: "uniquify"`.
6. It returns a per-item success/failure result to the content script.
7. The button renders complete, partial, or failed status.

Downloads use the Chrome profile's configured default download directory. The extension does not create a `Threads` subdirectory.

### Filename format

Use:

`threads_<username>_<post-id>_<two-digit-index>.<extension>`

Examples:

- `threads_wcvnzr_DanSdjRGhW-_01.mp4`
- `threads_wcvnzr_DanSdjRGhW-_02.jpg`

Unsafe filename characters are replaced with `_`. Videos use `.mp4` when the DOM source is an MP4 URL. Images use the recognized URL extension (`jpg`, `jpeg`, `png`, `webp`, or `gif`); unknown image extensions fall back to `.jpg`.

## Error Handling

- No current media: show a non-blocking button error and do not message the background.
- Blob-only video: skip it and report partial failure if other items download.
- Expired or rejected signed URL: preserve successful downloads and report the failed count.
- Background worker restart: each click is self-contained; no durable queue is required.
- Removed or recycled card during download: the Chrome downloads continue; UI updates only if the button is still connected.
- Duplicate click while loading: ignored by disabling the button until initiation results return.
- Extension context invalidated during development reload: fail silently on the page and recover after the page is refreshed.

No modal dialogs, alerts, or page-level navigation are used.

## Security and Privacy

- No external backend, analytics, telemetry, or account tracking.
- No cookies, local storage, authentication tokens, or browsing history are read.
- Media URLs exist only long enough to initiate the requested downloads.
- Background messages are schema-validated and accepted only from Threads tabs.
- No string evaluation, remotely hosted scripts, or page-supplied HTML injection.
- UI is built with DOM APIs and static text; page data is assigned with `textContent`.

The Web Store listing and privacy disclosure will state that the extension reads the active Threads page solely to identify user-requested media and that no data is collected or transmitted by the extension.

## Testing Strategy

### Unit tests

- Canonical post URL parsing and rejection cases.
- `srcset` maximum-width selection.
- Image/video URL validation.
- Profile and video-poster filtering.
- Mixed-media ordering and URL deduplication.
- Quote-card media exclusion.
- Filename sanitization, extensions, indexing, and conflicts.
- Download request schema validation.
- Complete, partial, and failed batch results with a mocked Chrome API.

### DOM fixture tests

Maintain minimal fixtures representing:

- Feed image post.
- Feed video post with a cover frame.
- Mixed video/image carousel.
- Individual post page.
- Thread chain with multiple action rows.
- Embedded quoted post.
- Virtualized node reused for another post ID.
- Post added after initial load.

Tests assert one button per eligible post, no button for media-free posts, correct placement after share, and correct reprocessing after mutation.

### Manual Chrome verification

- Load the unpacked `dist/` extension.
- Verify image-only, video-only, multi-image, and mixed posts on feed and detail pages.
- Verify new buttons after scrolling and after client-side navigation.
- Verify Korean and English Threads UI where available.
- Verify light and dark themes, hover, keyboard focus, and icon alignment.
- Verify downloads land in the configured Chrome download directory with unique filenames.
- Verify partial failure feedback using an expired test URL.
- Reload and update the extension to confirm stale page contexts recover after refresh.

## Packaging and Release

The build must support:

- `npm test`: unit and DOM-fixture tests.
- `npm run build`: clean production build into `dist/`.
- `npm run package`: create a Web Store-ready ZIP from `dist/`.

The repository will include:

- Local installation instructions.
- Manual verification checklist.
- Privacy policy text suitable for a static public page.
- Web Store description, permission rationale, and screenshot checklist.
- Extension icons at required sizes.

The local MVP and Web Store artifact use the same production build; there is no privileged development-only behavior.

## Acceptance Criteria

- Eligible posts on the feed and individual post pages display exactly one native-looking download action.
- Clicking it starts Chrome downloads for every supported media item currently loaded in that post.
- Mixed image/video posts do not download video poster frames or profile images.
- Files are saved to Chrome's configured download directory with predictable unique names.
- Infinite scrolling and SPA navigation add buttons without reload and without duplicate UI.
- A failed item does not cancel successful downloads.
- Automated tests pass and the production build contains no remote executable code.
- The extension requests no permissions beyond those required for Threads injection and Chrome downloads.
