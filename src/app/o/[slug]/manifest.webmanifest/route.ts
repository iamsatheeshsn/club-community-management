import { getOrgBySlug } from "@/lib/auth/session";
import { fileUrl } from "@/lib/storage";

export async function GET(_req: Request, ctx: RouteContext<"/o/[slug]/manifest.webmanifest">) {
  const { slug } = await ctx.params;
  const org = await getOrgBySlug(slug);
  if (!org) return new Response("Not found", { status: 404 });
  const logo = fileUrl(org.logoFileId);
  const manifest = {
    name: `${org.name} – Member App`,
    short_name: org.name.length > 14 ? org.name.split(" ").map((w) => w[0]).join("").slice(0, 6) : org.name,
    id: `/o/${slug}/app`,
    start_url: `/o/${slug}/app`,
    scope: `/o/${slug}/app`,
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4f6fb",
    theme_color: "#0b1f4d",
    icons: [
      ...(logo ? [{ src: logo, sizes: "192x192", type: "image/png", purpose: "any" }] : []),
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
  return Response.json(manifest, { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } });
}
