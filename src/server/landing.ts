"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";

export type GoToOrgState = { error?: string; slug?: string } | undefined;

/** "Go to your organization" on the landing page: checks the short name, then opens that club's login. */
export async function goToOrg(_prev: GoToOrgState, fd: FormData): Promise<GoToOrgState> {
  const typed = String(fd.get("slug") ?? "").trim();
  const area = fd.get("area") === "app" ? "app" : "admin";
  if (!typed) return { error: "Enter your organization’s short name." };

  // Accept a pasted link too (…/o/<slug>/…), and ignore a leading or trailing slash.
  const slug = (typed.match(/\/o\/([^/?#]+)/)?.[1] ?? typed).replace(/^\/+|\/+$/g, "").toLowerCase();
  if (!/^[a-z0-9-]+$/.test(slug)) return { error: "A short name has only letters, numbers and hyphens (-), with no spaces.", slug: typed };

  const org = await db.organization.findUnique({ where: { slug }, select: { id: true } });
  if (!org) return { error: `No organization has the short name “${slug}”. Check the spelling, or ask your club admin for the link.`, slug: typed };

  redirect(`/o/${slug}/${area}/login`);
}
