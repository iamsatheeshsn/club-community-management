import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { optimizeImage, resizeForDisplay } from "@/lib/image-optimize";
import { imageRule, thumbBucket, thumbUrl } from "@/lib/image-rules";

/** A noisy photo-like JPEG, so compression has real work to do. */
async function photo(width: number, height: number, format: "jpeg" | "png" | "webp" = "jpeg") {
  const noise = Buffer.alloc(width * height * 3);
  for (let i = 0; i < noise.length; i++) noise[i] = (i * 7919 + ((i / 3) | 0) * 31) % 256;
  return sharp(noise, { raw: { width, height, channels: 3 } })
    .blur(1.2)
    .toFormat(format, { quality: 95 })
    .toBuffer();
}

describe("image rules", () => {
  it("knows each upload module and falls back to a default", () => {
    expect(imageRule("logo").max).toBe(512);
    expect(imageRule("members").max).toBe(512);
    expect(imageRule("payment-proof").max).toBe(1600);
    expect(imageRule("something-new").max).toBe(1920);
  });

  it("rounds thumbnail requests up to a fixed size, doubled for sharp screens", () => {
    expect(thumbBucket(50)).toBe(64);
    expect(thumbBucket(129)).toBe(256);
    expect(thumbBucket(5000)).toBe(1080);
    expect(thumbUrl("/api/files/12", 36)).toBe("/api/files/12?s=128");
    expect(thumbUrl("/api/files/12", 400, "width")).toBe("/api/files/12?w=1080");
  });

  it("leaves anything that is not an uploaded file alone", () => {
    expect(thumbUrl(null, 36)).toBeNull();
    expect(thumbUrl("/icon-192.png", 36)).toBe("/icon-192.png");
    expect(thumbUrl("blob:http://x/1", 36)).toBe("blob:http://x/1");
    expect(thumbUrl("/api/files/12?download=1", 36)).toBe("/api/files/12?download=1");
  });
});

describe("server image optimization", () => {
  it("shrinks a large phone photo to WebP within the module's size", async () => {
    const input = await photo(4000, 3000);
    const out = await optimizeImage(input, "members");
    expect(out).not.toBeNull();
    const meta = await sharp(out!.bytes).metadata();
    expect(meta.format).toBe("webp");
    expect(Math.max(meta.width!, meta.height!)).toBe(512);
    expect(out!.bytes.length).toBeLessThan(input.length / 10);
  });

  it("keeps a WebP that is already within size (compressed in the browser)", async () => {
    expect(await optimizeImage(await photo(400, 300, "webp"), "members")).toBeNull();
  });

  it("never enlarges a small image", async () => {
    const out = await optimizeImage(await photo(300, 200, "png"), "banner");
    const meta = out ? await sharp(out.bytes).metadata() : await sharp(await photo(300, 200, "png")).metadata();
    expect(meta.width).toBe(300);
  });

  it("rejects bytes that are not an image", async () => {
    await expect(optimizeImage(Buffer.from("not an image at all"), "members")).rejects.toThrow();
  });

  it("makes square thumbnails whose shortest side is the requested size", async () => {
    const thumb = await resizeForDisplay(await photo(1200, 800), 128, "cover");
    const meta = await sharp(thumb).metadata();
    expect(meta.format).toBe("webp");
    expect(Math.min(meta.width!, meta.height!)).toBe(128);
  });
});
