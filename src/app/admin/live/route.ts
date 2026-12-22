import { requireSuper } from "@/lib/auth/session";
import { superNotifications } from "@/lib/notifications";

/** The platform admin's bell, for the portal while it stays open. */
export async function GET() {
  await requireSuper();
  return Response.json(await superNotifications(), { headers: { "Cache-Control": "no-store" } });
}
