import "server-only";
import { cookies } from "next/headers";

/**
 * Leaves a one-time toast message for the browser (read and cleared by <Toaster />).
 * Use in server actions that redirect or return nothing, where there is no form state to carry a message.
 */
export async function flash(message: string, tone: "success" | "error" | "info" = "success") {
  (await cookies()).set("cos_flash", JSON.stringify({ m: message, t: tone }), { path: "/", maxAge: 60, sameSite: "lax", httpOnly: false });
}
