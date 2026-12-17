/* In-browser image compression, run automatically by the upload pickers before a form is sent.
 * Big phone photos (often 3–8 MB) become WebP files of a few hundred KB, so uploads are quick on mobile data
 * and stay under the hosting request limit. The server optimizes again as a safety net (src/lib/image-optimize.ts). */
import { OPTIMIZABLE, type ImageRule } from "@/lib/image-rules";

/** Returns a resized WebP copy of `file`, or the file itself when it is not a photo, cannot be decoded,
 *  the browser cannot encode WebP, or the copy would not be smaller. Never throws. */
export async function compressImage(file: File, rule: ImageRule): Promise<File> {
  if (!OPTIMIZABLE.test(file.type) || typeof createImageBitmap !== "function") return file;
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); // honour the phone's EXIF rotation
  } catch {
    return file;
  }
  try {
    const scale = Math.min(1, rule.max / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", rule.quality));
    // Older Safari silently falls back to PNG: keep the original and let the server convert it.
    if (!blob || blob.type !== "image/webp") return file;
    if (scale === 1 && blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^./\\]+$/, "") || "image"}.webp`, { type: "image/webp", lastModified: Date.now() });
  } catch {
    return file;
  } finally {
    bmp.close();
  }
}

export function formatBytes(n: number) {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}
