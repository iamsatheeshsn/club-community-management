import { getOrgBySlug } from "@/lib/auth/session";
import { homeIconUrl } from "@/lib/club-icon";

export async function GET(req: Request, ctx: RouteContext<"/o/[slug]/manifest.webmanifest">) {
  const { slug } = await ctx.params;
  const org = await getOrgBySlug(slug);
  if (!org) return new Response("Not found", { status: 404 });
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
    description: `Member app for ${org.name}: notices, events, meetings, payments and your membership card.`,
    categories: ["social", "lifestyle"],
    prefer_related_applications: false,
    // lets the install screen ask navigator.getInstalledRelatedApps() whether this app is already installed
    related_applications: [{ platform: "webapp", url: new URL(`/o/${slug}/manifest.webmanifest`, req.url).toString() }],
    icons: [
      { src: homeIconUrl(org, "192.png"), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: homeIconUrl(org, "512.png"), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: homeIconUrl(org, "maskable-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
      ...(org.logoFileId ? [] : [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }]),
    ],
    shortcuts: [
      { name: "Notices", url: `/o/${slug}/app/notices`, icons: [{ src: homeIconUrl(org, "192.png"), sizes: "192x192" }] },
      { name: "Events", url: `/o/${slug}/app/events`, icons: [{ src: homeIconUrl(org, "192.png"), sizes: "192x192" }] },
    ],
  };
  return Response.json(manifest, { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } });
}
