import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import sharp from "sharp";

export async function generateIcons(root, dist) {
  const source = await readFile(join(root, "src/assets/icon.png"));
  const iconDirectory = join(dist, "icons");
  await mkdir(iconDirectory, { recursive: true });
  await Promise.all(
    [16, 32, 48, 128].map((size) =>
      sharp(source)
        .resize(size, size)
        .png()
        .toFile(join(iconDirectory, `icon-${size}.png`)),
    ),
  );
}
