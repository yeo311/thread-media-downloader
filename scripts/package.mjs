import { execFileSync } from "node:child_process";
import { mkdir, readdir, rm } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const release = join(root, "release");
const archive = join(release, "threads-media-downloader-0.1.0.zip");

execFileSync(process.execPath, [join(root, "scripts/build.mjs")], { stdio: "inherit" });
await rm(release, { recursive: true, force: true });
await mkdir(release, { recursive: true });

async function filesWithin(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await filesWithin(absolute)));
    else files.push(relative(dist, absolute));
  }
  return files.sort();
}

execFileSync("zip", ["-X", "-q", archive, ...(await filesWithin(dist))], {
  cwd: dist,
  stdio: "inherit",
});
