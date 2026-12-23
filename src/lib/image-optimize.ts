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

const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** The whole logo inside a square of `px`, without the plain edges around it. */
async function logoSquare(input: Uint8Array, px: number): Promise<Buffer> {
  const upright = await sharp(input, { failOn: "error" }).rotate().png().toBuffer();
  const trimmed = await sharp(upright).trim().toBuffer().catch(() => upright); // a one-colour image has nothing to trim
  return sharp(trimmed).resize({ width: px, height: px, fit: "contain", background: CLEAR }).png().toBuffer();
}

/** A logo as a square browser-tab icon, readable at 16 px. */
export function tabIcon(input: Uint8Array): Promise<Buffer> {
  return logoSquare(input, 64);
}

/** Is the visible part of a see-through logo nearly white? Then it would vanish on a white icon. */
async function isPaleLogo(logo: Buffer) {
  const { data } = await sharp(logo).ensureAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  let light = 0;
  let seen = 0;
  for (let i = 0; i < data.length; i += 4) {
    light += ((data[i] + data[i + 1] + data[i + 2]) / 3) * data[i + 3];
    seen += data[i + 3];
  }
  return seen > 0 && seen < (data.length / 4) * 255 * 0.9 && light / seen > 225;
}

/** A logo as a phone home screen icon: on a white tile (navy for a white logo), with room for the shape the phone cuts. */
export async function homeIcon(input: Uint8Array, px: number, shape: "square" | "rounded" | "maskable"): Promise<Buffer> {
  // Android may cut a maskable icon to a circle of 80% of its width: a 0.6 square stays (nearly) inside it
  const inner = Math.round(px * (shape === "maskable" ? 0.6 : 0.8));
  const logo = await logoSquare(input, inner);
  const fill = (await isPaleLogo(logo)) ? "#0b1f4d" : "#ffffff";
  const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}"><rect width="${px}" height="${px}" rx="${shape === "rounded" ? Math.round(px * 0.22) : 0}" fill="${fill}"/></svg>`;
  return sharp(Buffer.from(tile)).composite([{ input: logo, gravity: "centre" }]).png().toBuffer();
}
