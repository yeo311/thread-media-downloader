import { beforeEach, describe, expect, it } from "vitest";

import { findPostContexts, parsePostHref } from "./post-discovery";

function actionRow(extra = ""): string {
  return `<div data-actions>
    ${Array.from(
      { length: 4 },
      (_, index) =>
        `<div><div role="button"><svg aria-label="action-${index}"></svg></div></div>`,
    ).join("")}
    ${extra}
  </div>`;
}

function post(
  username: string,
  postId: string,
  options: { media?: boolean; extra?: string; actionExtra?: string } = {},
): string {
  const { media = true, extra = "", actionExtra = "" } = options;
  return `<article>
    <header><a href="/@${username}/post/${postId}"><time>1h</time></a></header>
    ${media ? `<img alt="Photo" src="https://scontent.cdninstagram.com/${postId}.jpg">` : ""}
    ${extra}
    ${actionRow(actionExtra)}
  </article>`;
}

describe("parsePostHref", () => {
  it("parses only exact canonical post paths", () => {
    expect(parsePostHref("/@wcvnzr/post/DanSdjRGhW-")).toEqual({
      username: "wcvnzr",
      postId: "DanSdjRGhW-",
      postPath: "/@wcvnzr/post/DanSdjRGhW-",
    });
    expect(parsePostHref("/@wcvnzr/post/DanSdjRGhW-/media")).toBeNull();
    expect(parsePostHref("/@wcvnzr")).toBeNull();
    expect(parsePostHref("not a post")).toBeNull();
  });
});

describe("findPostContexts", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("discovers one media post from its timestamp link", () => {
    document.body.innerHTML = post("wcvnzr", "one");

    const contexts = findPostContexts(document);

    expect(contexts).toHaveLength(1);
    expect(contexts[0]).toMatchObject({ username: "wcvnzr", postId: "one" });
    expect(contexts[0]?.card.tagName).toBe("ARTICLE");
    expect(contexts[0]?.actionRow.hasAttribute("data-actions")).toBe(true);
  });

  it("ignores a page-title post link without time", () => {
    document.body.innerHTML = `<a href="/@wcvnzr/post/title-only">Thread</a>${actionRow()}`;

    expect(findPostContexts(document)).toEqual([]);
  });

  it("discovers separate cards independently", () => {
    document.body.innerHTML = post("one", "p1") + post("two", "p2");

    expect(findPostContexts(document).map(({ postId }) => postId)).toEqual([
      "p1",
      "p2",
    ]);
  });

  it("does not let a quoted timestamp duplicate the outer action row", () => {
    document.body.innerHTML = post("outer", "outer-id", {
      extra: `<a href="/@quoted/post/quoted-id"><time>2h</time><img alt="Quoted" src="https://scontent.cdninstagram.com/quoted.jpg"></a>`,
    });

    const contexts = findPostContexts(document);

    expect(contexts).toHaveLength(1);
    expect(contexts[0]?.postId).toBe("outer-id");
  });

  it("recognizes an action row after an extension slot was appended", () => {
    document.body.innerHTML = post("wcvnzr", "existing", {
      actionExtra: `<div data-tmd-action-slot data-tmd-post-id="existing"></div>`,
    });

    expect(findPostContexts(document)).toHaveLength(1);
  });

  it("does not return a post without supported media", () => {
    document.body.innerHTML = post("wcvnzr", "text-only", { media: false });

    expect(findPostContexts(document)).toEqual([]);
  });
});
