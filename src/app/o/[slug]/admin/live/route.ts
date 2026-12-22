import { requireOrgAdmin } from "@/lib/auth/session";
import { orgUserNotifications } from "@/lib/notifications";

/** The signed-in admin's bell, for the portal while it stays open. */
export async function GET(_req: Request, ctx: RouteContext<"/o/[slug]/admin/live">) {
  const { org, can } = await requireOrgAdmin((await ctx.params).slug);
  return Response.json(await orgUserNotifications(org, can), { headers: { "Cache-Control": "no-store" } });
}
