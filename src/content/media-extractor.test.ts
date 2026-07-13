import { beforeEach, describe, expect, it } from "vitest";

import { extractMedia, parseSrcset } from "./media-extractor";

const POST_PATH = "/@wcvnzr/post/DanSdjRGhW-";
const CDN = "https://scontent.cdninstagram.com";

function renderCard(inner: string): HTMLElement {
  document.body.innerHTML = `<div id="card">${inner}</div>`;
  return document.querySelector<HTMLElement>("#card")!;
}

describe("parseSrcset", () => {
  it("returns the largest numeric width candidate", () => {
    expect(
      parseSrcset(
        `${CDN}/480.jpg 480w, ${CDN}/1080.jpg 1080w`,
      ),
    ).toBe(`${CDN}/1080.jpg`);
  });

  it("returns null when no width descriptor is valid", () => {
    expect(parseSrcset(`${CDN}/photo.jpg 2x`)).toBeNull();
  });
});

describe("extractMedia", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("extracts mixed media in DOM order and filters non-post images", () => {
    const card = renderCard(`
      <a href="${POST_PATH}"><time>1h</time></a>
      <a href="/@wcvnzr"><img alt="profile" src="${CDN}/avatar.jpg"></a>
      <div class="video-tile">
        <img alt="" src="${CDN}/video-cover.jpg?efg=video_default_cover_frame">
        <video src="${CDN}/first.mp4"></video>
      </div>
      <img alt="Photo" src="${CDN}/small.jpg"
        srcset="${CDN}/480.jpg 480w, ${CDN}/1080.jpg 1080w">
      <a href="/@quoted/post/quoted-id"><img alt="Quoted" src="${CDN}/quoted.jpg"></a>
    `);

    expect(extractMedia(card, POST_PATH)).toEqual({
      items: [
        { type: "video", url: `${CDN}/first.mp4` },
        { type: "image", url: `${CDN}/1080.jpg` },
      ],
      unsupportedCount: 0,
    });
  });

  it("deduplicates resolved URLs", () => {
    const card = renderCard(`
      <img alt="Photo" src="${CDN}/same.jpg">
      <img alt="Photo" src="${CDN}/same.jpg">
    `);

    expect(extractMedia(card, POST_PATH).items).toEqual([
      { type: "image", url: `${CDN}/same.jpg` },
    ]);
  });

  it("counts blob-only videos as unsupported", () => {
    const card = renderCard(`<video src="blob:https://www.threads.com/id"></video>`);

    expect(extractMedia(card, POST_PATH)).toEqual({
      items: [],
      unsupportedCount: 1,
    });
  });

  it("keeps an undescribed photo that is only a sibling of a video tile", () => {
    const card = renderCard(`
      <div><video src="${CDN}/video.mp4"></video></div>
      <img alt="" src="${CDN}/photo.jpg">
    `);

    expect(extractMedia(card, POST_PATH).items).toEqual([
      { type: "video", url: `${CDN}/video.mp4` },
      { type: "image", url: `${CDN}/photo.jpg` },
    ]);
  });

  it("rejects media from hosts outside the trusted Threads CDN allowlist", () => {
    const card = renderCard(`
      <img alt="Photo" src="https://evil.example/photo.jpg">
      <video src="https://evil.example/video.mp4"></video>
    `);

    expect(extractMedia(card, POST_PATH)).toEqual({
      items: [],
      unsupportedCount: 1,
    });
  });

  it("caps accepted media at 20 items", () => {
    const card = renderCard(
      Array.from(
        { length: 24 },
        (_, index) =>
          `<img alt="Photo" src="${CDN}/${index}.jpg">`,
      ).join(""),
    );

    expect(extractMedia(card, POST_PATH).items).toHaveLength(20);
  });
});
