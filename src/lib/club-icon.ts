// A club's own logo as app icons: the browser tab (o/[slug]/favicon.png) and the phone home screen (o/[slug]/icons/…).
import "server-only";
import { getOrgBySlug } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { readUpload } from "@/lib/storage";

/** Home screen icons: file name → size, shape and the CommunityOS icon used when the club has no (readable) logo. */
export const HOME_ICONS = {
  "192.png": { px: 192, shape: "rounded", fallback: "/icon-192.png" },
  "512.png": { px: 512, shape: "rounded", fallback: "/icon-512.png" },
  "maskable-512.png": { px: 512, shape: "maskable", fallback: "/icon-maskable-512.png" }, // Android cuts it to its own shape
  "apple-180.png": { px: 180, shape: "square", fallback: "/apple-touch-icon.png" }, // iPhone rounds the corners itself
} as const;
export type HomeIcon = keyof typeof HOME_ICONS;

/** Address of a home screen icon. It carries the logo's file id, so a new logo gets a new address. */
export function homeIconUrl(org: { slug: string; logoFileId: number | null } | null, name: HomeIcon) {
  return org?.logoFileId ? `/o/${org.slug}/icons/${name}?v=${org.logoFileId}` : HOME_ICONS[name].fallback;
}

/** Answers an icon request with the club's logo drawn by `draw`, or sends the browser to the CommunityOS icon. */
export async function clubIconResponse(slug: string, draw: (logo: Uint8Array) => Promise<Buffer>, fallback: string) {
  const org = await getOrgBySlug(slug);
  const asset = org?.logoFileId ? await db.fileAsset.findUnique({ where: { id: org.logoFileId } }) : null;
  const logo = asset && (await readUpload(asset.storedPath));
  const png = logo && (await draw(logo).catch(() => null));
  if (!png) return new Response(null, { status: 307, headers: { Location: fallback, "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=604800, stale-while-revalidate=86400", "X-Content-Type-Options": "nosniff" },
  });
}
