// Threads serves post/profile media from Instagram's CDN, observed as
// `scontent-<region>.cdninstagram.com` and `<type>-<region>.xx.fbcdn.net`
// (e.g. https://www.threads.com/@zuck). Restricting downloads to these
// suffixes stops a page that manages to fake a post card's DOM shape from
// tricking the extension into fetching an arbitrary attacker-hosted URL.
const TRUSTED_MEDIA_HOST_SUFFIXES = [".cdninstagram.com", ".fbcdn.net"];

export function isTrustedMediaHost(hostname: string): boolean {
  return TRUSTED_MEDIA_HOST_SUFFIXES.some(
    (suffix) => hostname === suffix.slice(1) || hostname.endsWith(suffix),
  );
}
