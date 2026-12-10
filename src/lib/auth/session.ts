import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { orgAccessAllowed } from "@/lib/domain";
import { todayUTC } from "@/lib/format";
import { can, type Capability, type OrgRoleName } from "@/lib/permissions";
import { COOKIE, signToken, verifyToken, type MemberSession, type OrgSession, type SuperSession } from "./jwt";

const DAY = 86400;

async function setCookie(name: string, value: string, maxAge: number) {
  const jar = await cookies();
  jar.set(name, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
}

export async function startSession(
  kind: "super" | "org" | "member",
  payload: Omit<SuperSession, "realm"> | Omit<OrgSession, "realm"> | Omit<MemberSession, "realm">,
  remember = false,
) {
  const maxAge = kind === "member" ? 30 * DAY : remember ? 7 * DAY : DAY / 2;
  const token = await signToken({ ...payload, realm: kind }, maxAge);
  await setCookie(COOKIE[kind], token, maxAge);
}

export async function endSession(kind: "super" | "org" | "member") {
  (await cookies()).delete(COOKIE[kind]);
}

export const getSuperSession = cache(async () => {
  const s = await verifyToken<SuperSession>((await cookies()).get(COOKIE.super)?.value);
  return s?.realm === "super" ? s : null;
});

export const getOrgSession = cache(async () => {
  const s = await verifyToken<OrgSession>((await cookies()).get(COOKIE.org)?.value);
  return s?.realm === "org" ? s : null;
});

export const getMemberSession = cache(async () => {
  const s = await verifyToken<MemberSession>((await cookies()).get(COOKIE.member)?.value);
  return s?.realm === "member" ? s : null;
});

export async function requireSuper() {
  const s = await getSuperSession();
  if (!s) redirect("/admin/login");
  return s;
}

export const getOrgBySlug = cache(async (slug: string) => {
  return db.organization.findUnique({ where: { slug } });
});

export type OrgCtx = Awaited<ReturnType<typeof requireOrgAdmin>>;

/** Verifies an org-admin session for this slug, active subscription and (optionally) a capability. */
export async function requireOrgAdmin(slug: string, cap?: Capability) {
  const s = await getOrgSession();
  if (!s || s.slug !== slug) redirect(`/o/${slug}/admin/login`);
  const org = await getOrgBySlug(slug);
  // ?reauth=1 stops the login page bouncing a still-signed but stale session straight back here.
  if (!org || org.id !== s.orgId) redirect(`/o/${slug}/admin/login?reauth=1`);
  if (!orgAccessAllowed(org, todayUTC())) redirect(`/o/${slug}/admin/login?blocked=1`);
  const user = await db.orgUser.findFirst({ where: { id: s.uid, orgId: org.id, isActive: true } });
  if (!user) redirect(`/o/${slug}/admin/login?reauth=1`);
  const role = user.role as OrgRoleName;
  if (cap && !can(role, cap)) throw new Error("You do not have permission to perform this action.");
  return { org, user, role, can: (c: Capability) => can(role, c) };
}

export async function requireMember(slug: string) {
  const s = await getMemberSession();
  if (!s || s.slug !== slug) redirect(`/o/${slug}/app/login`);
  const org = await getOrgBySlug(slug);
  if (!org || org.id !== s.orgId) redirect(`/o/${slug}/app/login?reauth=1`);
  if (!orgAccessAllowed(org, todayUTC())) redirect(`/o/${slug}/app/login?blocked=1`);
  const member = await db.member.findFirst({
    where: { id: s.uid, orgId: org.id, status: { in: ["ACTIVE", "EXPIRED", "PENDING"] } },
  });
  if (!member) redirect(`/o/${slug}/app/login?reauth=1`);
  return { org, member };
}
