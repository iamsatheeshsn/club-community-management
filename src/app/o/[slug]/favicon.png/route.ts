import { clubIconResponse } from "@/lib/club-icon";
import { tabIcon } from "@/lib/image-optimize";

/** The club's logo as a square browser-tab icon. Linked with ?v=<logo file id>, so a new logo gets a new address. */
export async function GET(req: Request, ctx: RouteContext<"/o/[slug]/favicon.png">) {
  const { slug } = await ctx.params;
  return clubIconResponse(slug, tabIcon, "/favicon.ico");
}
