/* Image size rules shared by the browser (compression before upload) and the server (safety net, thumbnails),
 * so both agree on how large each kind of picture may be. No server-only imports: client components use this too. */

/** Longest side in pixels and WebP quality (0–1) for an uploaded image. */
export type ImageRule = { max: number; quality: number };

/** Per upload module (FileAsset.module). Sizes follow where the picture is shown: logos and member photos appear
 *  at most ~100px wide (512 leaves room for sharp screens), banners span a desktop screen, and documents and
 *  payment screenshots stay large enough to read every digit. */
export const IMAGE_RULES: Record<string, ImageRule> = {
  logo: { max: 512, quality: 0.86 },
  members: { max: 512, quality: 0.8 },
  banner: { max: 1920, quality: 0.8 },
  events: { max: 1600, quality: 0.8 },
  notices: { max: 1920, quality: 0.82 },
  meetings: { max: 1920, quality: 0.82 },
  finance: { max: 2000, quality: 0.85 },
  "bank-reconciliation": { max: 2400, quality: 0.85 },
  "payment-proof": { max: 1600, quality: 0.85 },
  forums: { max: 1600, quality: 0.8 },
};
export const DEFAULT_IMAGE_RULE: ImageRule = { max: 1920, quality: 0.82 };

export function imageRule(module: string | undefined): ImageRule {
  return (module && IMAGE_RULES[module]) || DEFAULT_IMAGE_RULE;
}

/** Image types we re-encode. GIF/SVG/HEIC and documents are left as they are. */
export const OPTIMIZABLE = /^image\/(jpeg|png|webp)$/;

/** Sizes the file route resizes to. Requests round up to the next one so the cache stays small. */
export const THUMB_SIZES = [64, 128, 256, 384, 640, 1080] as const;

export function thumbBucket(px: number) {
  return THUMB_SIZES.find((s) => s >= px) ?? THUMB_SIZES[THUMB_SIZES.length - 1];
}

/**
 * A smaller copy of an uploaded image for display at `cssPx` CSS pixels (doubled for sharp screens).
 * `fit: "cover"` is for square crops such as avatars (shortest side ≥ size); "width" for banners and cards.
 * Anything that is not one of our /api/files URLs (data: previews, static icons) is returned unchanged.
 */
export function thumbUrl<T extends string | null | undefined>(src: T, cssPx: number, fit: "cover" | "width" = "cover"): T {
  if (!src || !/^\/api\/files\/\d+$/.test(src)) return src;
  return `${src}?${fit === "cover" ? "s" : "w"}=${thumbBucket(Math.ceil(cssPx * 2))}` as T;
}
