"use server";

import { flash } from "@/lib/flash";
import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyCaptcha } from "@/lib/auth/captcha";
import { clearAttempts, tooManyAttempts } from "@/lib/auth/ratelimit";
import { endSession, getMemberSession, getOrgSession, getSuperSession, requireMember, startSession } from "@/lib/auth/session";
import { orgAccessAllowed } from "@/lib/domain";
import { todayUTC } from "@/lib/format";
import { zMemberPassword } from "@/lib/member-fields";
import { fieldErrors, formObject, type ActionResult } from "@/lib/action";

async function ip() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

const BLOCKED_MSG = "This organization's subscription is inactive or has expired. Please contact the platform administrator.";

export async function superLogin(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const f = formObject(fd);
  const key = `super:${await ip()}:${f.username}`;
  if (tooManyAttempts(key)) return { error: "Too many attempts. Please wait a few minutes." };
  if (!(await verifyCaptcha(f.captcha ?? ""))) return { error: "Incorrect captcha. Please try again." };
  const user = await db.superAdmin.findUnique({ where: { username: f.username ?? "" } });
  if (!user || !(await bcrypt.compare(f.password ?? "", user.passwordHash))) return { error: "Invalid username or password." };
  clearAttempts(key);
  await startSession("super", { uid: user.id, name: user.name });
  await flash("Signed in successfully. Welcome back!");
  redirect("/admin/organizations");
}

export async function orgLogin(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const f = formObject(fd);
  const key = `org:${slug}:${await ip()}:${f.username}`;
  if (tooManyAttempts(key)) return { error: "Too many attempts. Please wait a few minutes." };
  if (!(await verifyCaptcha(f.captcha ?? ""))) return { error: "Incorrect captcha. Please try again." };
  const org = await db.organization.findUnique({ where: { slug } });
  if (!org) return { error: "Organization not found." };
  const user = await db.orgUser.findUnique({ where: { orgId_username: { orgId: org.id, username: f.username ?? "" } } });
  if (!user || !user.isActive || !(await bcrypt.compare(f.password ?? "", user.passwordHash)))
    return { error: "Invalid username or password." };
  if (!orgAccessAllowed(org, todayUTC())) return { error: BLOCKED_MSG };
  clearAttempts(key);
  await startSession("org", { uid: user.id, orgId: org.id, slug, role: user.role, name: user.name }, f.remember === "on");
  await flash("Signed in successfully. Welcome back!");
  redirect(`/o/${slug}/admin/dashboard`);
}

export async function memberLogin(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const f = formObject(fd);
  const mobile = (f.mobile ?? "").replace(/\s+/g, "");
  const key = `mem:${slug}:${await ip()}:${mobile}`;
  if (tooManyAttempts(key, 10)) return { error: "Too many attempts. Please wait a few minutes." };
  const org = await db.organization.findUnique({ where: { slug } });
  if (!org) return { error: "Organization not found." };
  const member = await db.member.findUnique({ where: { orgId_mobile: { orgId: org.id, mobile } } });
  if (!member || !member.pinHash || member.status === "INACTIVE" || !(await bcrypt.compare(f.password ?? "", member.pinHash)))
    return { error: "Invalid mobile number or password." };
  if (!orgAccessAllowed(org, todayUTC())) return { error: BLOCKED_MSG };
  clearAttempts(key);
  await startSession("member", { uid: member.id, orgId: org.id, slug, name: member.name });
  await flash("Signed in successfully. Welcome back!");
  redirect(member.mustChangePin ? `/o/${slug}/app/pin` : `/o/${slug}/app`);
}

export async function superLogout() {
  await endSession("super");
  await flash("You have been signed out.");
  redirect("/admin/login");
}

export async function orgLogout() {
  const s = await getOrgSession();
  await endSession("org");
  await flash("You have been signed out.");
  redirect(s ? `/o/${s.slug}/admin/login` : "/");
}

export async function memberLogout() {
  const s = await getMemberSession();
  await endSession("member");
  await flash("You have been signed out.");
  redirect(s ? `/o/${s.slug}/app/login` : "/");
}

const pwSchema = z
  .object({
    current: z.string().min(1, "Enter your current password"),
    next: z.string().min(8, "New password must be at least 8 characters"),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export async function changeSuperPassword(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await getSuperSession();
  if (!s) redirect("/admin/login");
  const p = pwSchema.safeParse(formObject(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const u = await db.superAdmin.findUnique({ where: { id: s.uid } });
  if (!u || !(await bcrypt.compare(p.data.current, u.passwordHash))) return { error: "Current password is incorrect." };
  await db.superAdmin.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(p.data.next, 10) } });
  return { ok: true, message: "Password changed successfully." };
}

export async function changeOrgPassword(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await getOrgSession();
  if (!s) redirect("/");
  const p = pwSchema.safeParse(formObject(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  const u = await db.orgUser.findFirst({ where: { id: s.uid, orgId: s.orgId } });
  if (!u || !(await bcrypt.compare(p.data.current, u.passwordHash))) return { error: "Current password is incorrect." };
  await db.orgUser.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(p.data.next, 10) } });
  return { ok: true, message: "Password changed successfully." };
}

/** Change password from the login screen (username + current password). */
export async function changeOrgPasswordPublic(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const f = formObject(fd);
  const key = `orgpw:${slug}:${await ip()}`;
  if (tooManyAttempts(key)) return { error: "Too many attempts. Please wait a few minutes." };
  const p = pwSchema.safeParse(f);
  if (!p.success) return { error: p.error.issues[0].message };
  const org = await db.organization.findUnique({ where: { slug } });
  const u = org && (await db.orgUser.findUnique({ where: { orgId_username: { orgId: org.id, username: f.username ?? "" } } }));
  if (!u || !(await bcrypt.compare(p.data.current, u.passwordHash))) return { error: "Username or current password is incorrect." };
  await db.orgUser.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(p.data.next, 10) } });
  return { ok: true, message: "Password changed. You can now sign in with the new password." };
}

const memberPwSchema = z
  .object({ current: z.string().optional(), password: zMemberPassword, confirm: z.string().optional() })
  .refine((v) => v.password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

/** Member app: replaces the first password from the admin, or changes the member's own (then the current one is needed). */
export async function changeMemberPassword(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await getMemberSession();
  if (!s) redirect("/");
  const { member } = await requireMember(s.slug);
  const p = memberPwSchema.safeParse(formObject(fd));
  if (!p.success) return { ...fieldErrors(p.error), error: p.error.issues[0].message };
  if (!member.mustChangePin) {
    const key = `mempw:${member.id}`;
    if (tooManyAttempts(key)) return { error: "Too many attempts. Please wait a few minutes." };
    if (!member.pinHash || !(await bcrypt.compare(p.data.current ?? "", member.pinHash))) return { error: "Current password is incorrect.", fieldErrors: { current: "Incorrect password" } };
    clearAttempts(key);
  }
  if (member.pinHash && (await bcrypt.compare(p.data.password, member.pinHash))) return { error: "Choose a password different from the one you have now.", fieldErrors: { password: "Same as the current password" } };
  await db.member.update({ where: { id: member.id, orgId: member.orgId }, data: { pinHash: await bcrypt.hash(p.data.password, 10), mustChangePin: false } });
  await flash("Your password has been updated.");
  redirect(`/o/${s.slug}/app`);
}
