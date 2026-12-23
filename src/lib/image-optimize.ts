import sharp from "sharp";
import { imageRule } from "@/lib/image-rules";

// Server-side image optimization with sharp. The upload pickers already compress in the browser; this is the
// safety net for anything that arrives unoptimized (old browsers, scripts, API clients), and it also makes the
// resized thumbnails served by /api/files/[id]?s=|w=.

sharp.cache(false); // serverless functions: keep memory flat, the thumbnail cache lives on disk instead
sharp.concurrency(1);

export type Optimized = { bytes: Buffer; ext: "webp"; mime: "image/webp" };

/** Converts an uploaded JPEG/PNG/WebP to WebP sized for `module` (see IMAGE_RULES). Returns null when the file is
 *  best kept as is: already a WebP within size (compressed by the browser), or re-encoding would not make it smaller.
 *  Throws when the bytes are not a decodable image. */
export async function optimizeImage(input: Buffer, module: string): Promise<Optimized | null> {
  const rule = imageRule(module);
  const meta = await sharp(input, { failOn: "error" }).metadata();
  if (!meta.width || !meta.height) throw new Error("not an image");
  const longest = Math.max(meta.width, meta.height);
  const needsResize = longest > rule.max;
  const rotated = !!meta.orientation && meta.orientation !== 1;
  if (meta.format === "webp" && !needsResize && !rotated) return null;

  const bytes = await sharp(input, { failOn: "error" })
    .rotate() // apply EXIF orientation, then drop the metadata (also strips GPS location from phone photos)
    .resize({ width: rule.max, height: rule.max, fit: "inside", withoutEnlargement: true })
    .webp({ quality: Math.round(rule.quality * 100), effort: 4, smartSubsample: true })
    .toBuffer();
  if (!needsResize && !rotated && bytes.length >= input.length) return null;
  return { bytes, ext: "webp", mime: "image/webp" };
}

/** A display-size copy: `fit: "cover"` makes the shortest side `px` (avatars, square tiles); "width" caps the width. */
export async function resizeForDisplay(input: Uint8Array, px: number, fit: "cover" | "width"): Promise<Buffer> {
  return sharp(input, { failOn: "error" })
    .rotate()
    .resize(fit === "cover" ? { width: px, height: px, fit: "outside", withoutEnlargement: true } : { width: px, withoutEnlargement: true })
    .webp({ quality: px <= 128 ? 72 : 78, effort: 4, smartSubsample: true })
    .toBuffer();
}

/** A logo as a square browser-tab icon: plain edges are cut off so it stays readable at 16 px, and nothing is cropped. */
export async function tabIcon(input: Uint8Array): Promise<Buffer> {
  const upright = await sharp(input, { failOn: "error" }).rotate().png().toBuffer();
  const trimmed = await sharp(upright).trim().toBuffer().catch(() => upright); // a one-colour image has nothing to trim
  return sharp(trimmed).resize({ width: 64, height: 64, fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
}
