import { z } from "zod";
import { requireMember } from "@/lib/auth/session";
import { memberLive, readMemberNotifications } from "@/lib/notifications";

type Ctx = RouteContext<"/o/[slug]/app/new-content">;
const NO_STORE = { headers: { "Cache-Control": "no-store" } };

/** The signed-in member's unread counts and bell, for the app while it stays open. */
export async function GET(_req: Request, ctx: Ctx) {
  const { org, member } = await requireMember((await ctx.params).slug);
  return Response.json(await memberLive(org, member), NO_STORE);
}

const readBody = z.object({ read: z.array(z.string().max(40)).max(200) });

/** Marks bell entries as read, then answers like GET. */
export async function POST(req: Request, ctx: Ctx) {
  const { org, member } = await requireMember((await ctx.params).slug);
  const body = readBody.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Bad request" }, { status: 400 });
  await readMemberNotifications(org, member, body.data.read);
  return Response.json(await memberLive(org, member), NO_STORE);
}
