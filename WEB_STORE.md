# Chrome Web Store Submission

## Short description

Download images and videos currently displayed in individual Threads posts.

## Detailed description

Threads Media Downloader adds a small download action beside the normal post actions on Threads. Click it to save all supported images and MP4 videos currently loaded in that post through Chrome's built-in download manager. It works on the feed and individual post pages, including posts added by infinite scrolling.

The extension does not use a server, collect analytics, inspect cookies, or call private Threads APIs. It downloads only after an explicit user click.

## Single purpose

Enable user-requested downloads of media already displayed in an individual Threads post.

## Permission rationale

- `downloads`: required to start and name files in Chrome's normal download manager without opening separate tabs.
- `https://www.threads.com/*` content-script match: required to identify post media and add the download action on Threads only.

No broad host permission, cookie access, browsing-history access, remote code, or external backend is used.

## Privacy disclosure

No user data is collected or transmitted. Signed media URLs are handled locally and only long enough to start downloads requested by the user. Publish `PRIVACY.md` at a public HTTPS URL and enter that URL in the listing.

## Suggested screenshots

1. Download action beside the share action on a mixed-media feed post.
2. Loading and success states.
3. Downloaded indexed filenames in Chrome's download manager.
4. Download action on an individual post page.

Screenshots must not expose private accounts, notifications, direct messages, or unrelated browser UI.

## Submission checklist

- Run `npm ci && npm test && npx tsc --noEmit && npm run package`.
- Confirm the ZIP root contains `manifest.json`, bundles, CSS, and icons.
- Load the exact ZIP build unpacked and complete `docs/manual-verification.md`.
- Publish the privacy policy and add the support contact.
- Supply 128x128 icon, screenshots, category, language, and distribution regions.
- Reconfirm the permission warning matches the single-purpose explanation.
- Verify no source map, test fixture, signed media URL, or development file is shipped.
