import { getOrgBySlug } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { tabIcon } from "@/lib/image-optimize";
import { readUpload } from "@/lib/storage";

/** The club's logo as a square browser-tab icon. Linked with ?v=<logo file id>, so a new logo gets a new address. */
export async function GET(req: Request, ctx: RouteContext<"/o/[slug]/favicon.png">) {
  const { slug } = await ctx.params;
  const org = await getOrgBySlug(slug);
  const asset = org?.logoFileId ? await db.fileAsset.findUnique({ where: { id: org.logoFileId } }) : null;
  const logo = asset && (await readUpload(asset.storedPath));
  const png = logo && (await tabIcon(logo).catch(() => null));
  // no logo, or one that can't be read: the CommunityOS icon
  if (!png) return new Response(null, { status: 307, headers: { Location: "/favicon.ico", "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=604800, stale-while-revalidate=86400", "X-Content-Type-Options": "nosniff" },
  });
}
