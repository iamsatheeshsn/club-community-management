// Shared result type + helpers for server actions used with useActionState.
import { z } from "zod";

export type ActionResult =
  | { ok?: boolean; message?: string; error?: string; fieldErrors?: Record<string, string> }
  | undefined;

export function fieldErrors(err: z.ZodError): ActionResult {
  const fe: Record<string, string> = {};
  for (const issue of err.issues) {
    const k = String(issue.path[0] ?? "");
    if (!fe[k]) fe[k] = issue.message;
  }
  return { error: "Please correct the highlighted fields.", fieldErrors: fe };
}

/** FormData → plain object (single values; empty strings become undefined). */
export function formObject(fd: FormData): Record<string, string | undefined> {
  const o: Record<string, string | undefined> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v !== "string") continue;
    const t = v.trim();
    o[k] = t === "" ? undefined : t;
  }
  return o;
}

// common zod pieces
export const zReq = (label: string, max = 200) => z.string({ error: `${label} is required` }).min(1, `${label} is required`).max(max);
export const zOpt = (max = 500) => z.string().max(max).optional();
export const zDate = (label: string) => z.string({ error: `${label} is required` }).regex(/^\d{4}-\d{2}-\d{2}$/, `${label} is required`);
export const zOptDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();
export const zMoney = (label: string) =>
  z.coerce.number({ error: `${label} must be a number` }).min(0, `${label} cannot be negative`).max(99999999, `${label} is too large`);
export const zMobile = (label = "Mobile number") =>
  z.string({ error: `${label} is required` }).regex(/^\+?[0-9 ]{10,15}$/, `${label} must be 10–15 digits`);

export function isUniqueError(e: unknown) {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
}

export function errMsg(e: unknown) {
  if (e instanceof Error && (e.name === "UploadError" || e.message.startsWith("You do not have permission"))) return e.message;
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
  console.error(e);
  return "Something went wrong. Please try again.";
}
