import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

import { generateIcons } from "./generate-icons.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

await Promise.all([
  build({
    entryPoints: [join(root, "src/content/index.ts")],
    outfile: join(dist, "content.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "chrome120",
    minify: true,
    legalComments: "none",
  }),
  build({
    entryPoints: [join(root, "src/background/index.ts")],
    outfile: join(dist, "background.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "chrome120",
    minify: true,
    legalComments: "none",
  }),
]);

await cp(join(root, "src/content/content.css"), join(dist, "content.css"));
const manifest = await readFile(join(root, "manifest.json"), "utf8");
await writeFile(join(dist, "manifest.json"), `${manifest.trim()}\n`, "utf8");
await generateIcons(root, dist);
