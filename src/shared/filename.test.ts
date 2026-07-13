import { describe, expect, it } from "vitest";

import { buildFilename } from "./filename";

describe("buildFilename", () => {
  it("builds a sanitized indexed filename", () => {
    expect(
      buildFilename(
        "wc/vnzr",
        "Dan:SdjRGhW-",
        { type: "image", url: "https://cdn.example/photo.webp?token=1" },
        1,
      ),
    ).toBe("threads_wc_vnzr_Dan_SdjRGhW-_01.webp");
  });

  it("falls back to jpg and mp4 extensions", () => {
    expect(
      buildFilename("u", "p", { type: "image", url: "https://cdn/x" }, 2),
    ).toBe("threads_u_p_02.jpg");
    expect(
      buildFilename("u", "p", { type: "video", url: "https://cdn/x" }, 3),
    ).toBe("threads_u_p_03.mp4");
  });
});
