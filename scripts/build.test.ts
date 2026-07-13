import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const root = process.cwd();

describe("production extension artifact", () => {
  it("contains only local Manifest V3 code with minimal permissions", () => {
    execFileSync("npm", ["run", "build"], { cwd: root, stdio: "pipe" });

    const manifest = JSON.parse(
      readFileSync(join(root, "dist/manifest.json"), "utf8"),
    ) as {
      manifest_version: number;
      permissions: string[];
      background: { service_worker: string };
      content_scripts: Array<{ matches: string[] }>;
    };

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toEqual(["downloads"]);
    expect(manifest.background.service_worker).toBe("background.js");
    expect(manifest.content_scripts[0]?.matches).toEqual([
      "https://www.threads.com/*",
    ]);

    for (const file of ["content.js", "background.js"]) {
      const source = readFileSync(join(root, "dist", file), "utf8");
      expect(source).not.toContain("http://");
      expect(source).not.toContain("eval(");
      expect(source).not.toMatch(/x[a-z0-9]{6,}\s+x[a-z0-9]{6,}/);
    }

    for (const size of [16, 32, 48, 128]) {
      expect(statSync(join(root, `dist/icons/icon-${size}.png`)).size).toBeGreaterThan(0);
    }
    expect(() => statSync(join(root, "dist/content.js.map"))).toThrow();
  });
});
