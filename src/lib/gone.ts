import "server-only";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/action";
import { flash } from "@/lib/flash";

/**
 * For actions on something that was deactivated, closed or changed by someone else while this page was open:
 * says so, and refreshes the page so it stops offering it. Without this the button would seem to do nothing.
 */
export async function gone(slug: string | null, what: string) {
  await stale(slug, `This ${what} has changed or is no longer available. The page now shows the latest.`);
}

/** The same with its own message, for forms (`return stale(...)`). */
export async function stale(slug: string | null, message: string): Promise<ActionResult> {
  await flash(message, "error"); // a toast, because the form itself may disappear with the refresh
  revalidatePath(slug ? `/o/${slug}` : "/admin", "layout");
  return { error: message };
}
