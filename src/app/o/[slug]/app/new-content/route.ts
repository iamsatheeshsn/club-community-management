import { requireMember } from "@/lib/auth/session";
import { newCounts } from "@/lib/new-content";

/** The signed-in member's NEW counts, for the home screen while it stays open. */
export async function GET(_req: Request, ctx: RouteContext<"/o/[slug]/app/new-content">) {
  const { member } = await requireMember((await ctx.params).slug);
  return Response.json(await newCounts(member), { headers: { "Cache-Control": "no-store" } });
}
