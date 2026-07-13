import { beforeEach, describe, expect, it } from "vitest";

import { extractMedia, parseSrcset } from "./media-extractor";

const POST_PATH = "/@wcvnzr/post/DanSdjRGhW-";

function renderCard(inner: string): HTMLElement {
  document.body.innerHTML = `<div id="card">${inner}</div>`;
  return document.querySelector<HTMLElement>("#card")!;
}

describe("parseSrcset", () => {
  it("returns the largest numeric width candidate", () => {
    expect(
      parseSrcset(
        "https://cdn.example/480.jpg 480w, https://cdn.example/1080.jpg 1080w",
      ),
    ).toBe("https://cdn.example/1080.jpg");
  });

  it("returns null when no width descriptor is valid", () => {
    expect(parseSrcset("https://cdn.example/photo.jpg 2x")).toBeNull();
  });
});

describe("extractMedia", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("extracts mixed media in DOM order and filters non-post images", () => {
    const card = renderCard(`
      <a href="${POST_PATH}"><time>1h</time></a>
      <a href="/@wcvnzr"><img alt="profile" src="https://cdn.example/avatar.jpg"></a>
      <div class="video-tile">
        <img alt="" src="https://cdn.example/video-cover.jpg?efg=video_default_cover_frame">
        <video src="https://cdn.example/first.mp4"></video>
      </div>
      <img alt="Photo" src="https://cdn.example/small.jpg"
        srcset="https://cdn.example/480.jpg 480w, https://cdn.example/1080.jpg 1080w">
      <a href="/@quoted/post/quoted-id"><img alt="Quoted" src="https://cdn.example/quoted.jpg"></a>
    `);

    expect(extractMedia(card, POST_PATH)).toEqual({
      items: [
        { type: "video", url: "https://cdn.example/first.mp4" },
        { type: "image", url: "https://cdn.example/1080.jpg" },
      ],
      unsupportedCount: 0,
    });
  });

  it("deduplicates resolved URLs", () => {
    const card = renderCard(`
      <img alt="Photo" src="https://cdn.example/same.jpg">
      <img alt="Photo" src="https://cdn.example/same.jpg">
    `);

    expect(extractMedia(card, POST_PATH).items).toEqual([
      { type: "image", url: "https://cdn.example/same.jpg" },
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
      <div><video src="https://cdn.example/video.mp4"></video></div>
      <img alt="" src="https://cdn.example/photo.jpg">
    `);

    expect(extractMedia(card, POST_PATH).items).toEqual([
      { type: "video", url: "https://cdn.example/video.mp4" },
      { type: "image", url: "https://cdn.example/photo.jpg" },
    ]);
  });

  it("caps accepted media at 20 items", () => {
    const card = renderCard(
      Array.from(
        { length: 24 },
        (_, index) =>
          `<img alt="Photo" src="https://cdn.example/${index}.jpg">`,
      ).join(""),
    );

    expect(extractMedia(card, POST_PATH).items).toHaveLength(20);
  });
});
