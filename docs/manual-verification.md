# Manual Verification Record

Date: 2026-07-13

Extension version: 0.1.0

Main branch commit before this record: `a729d4f`

## Automated verification

The following commands completed successfully on the merged `main` branch:

```bash
npm ci
npm test
npx tsc --noEmit
npm run build
npm run package
```

Results:

- Vitest: 9 test files, 31 tests passed.
- TypeScript typecheck: passed.
- Production build: passed.
- Web Store ZIP: generated at `release/threads-media-downloader-0.1.0.zip`.

## Live Threads verification

Environment: user-operated Chrome session with an authenticated Threads feed open at `https://www.threads.com/`.

| Scenario | Result | Evidence |
| --- | --- | --- |
| Threads card structure | PASS | Live DOM contained canonical timestamp post links, image/video media, and a four-action like/reply/repost/share row matching the extension's structural discovery rules. |
| Extension content script target | PASS | The tested page URL was `https://www.threads.com/`, matching the Manifest V3 content-script declaration. |
| Download action and Chrome download flow | PASS | The user loaded the unpacked build and confirmed that clicking the action downloaded the media successfully. |

## Known limits

- The extension downloads only media currently loaded in the selected post card.
- Blob, HLS, and DASH-only sources are intentionally not downloaded.
- Original assets not exposed through the page DOM are out of scope.
- The user-facing confirmation above covers the successful download flow. Re-run the image-only, video-only, mixed-carousel, infinite-scroll, and SPA-navigation checklist in `README.md` before a public Web Store submission.
