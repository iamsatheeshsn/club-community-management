import { HOME_ICONS, clubIconResponse, type HomeIcon } from "@/lib/club-icon";
import { homeIcon } from "@/lib/image-optimize";

/** The club's logo as the member app's home screen icon (see HOME_ICONS for the names). */
export async function GET(req: Request, ctx: RouteContext<"/o/[slug]/icons/[name]">) {
  const { slug, name } = await ctx.params;
  if (!Object.hasOwn(HOME_ICONS, name)) return new Response("Not found", { status: 404 });
  const { px, shape, fallback } = HOME_ICONS[name as HomeIcon];
  return clubIconResponse(slug, (logo) => homeIcon(logo, px, shape), fallback);
}
