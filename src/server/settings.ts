"use server";

import { gone } from "@/lib/gone";
import { flash } from "@/lib/flash";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, isUniqueError, zMoney, zOpt, zReq, type ActionResult } from "@/lib/action";
import { deleteUpload, isFile, saveUpload } from "@/lib/storage";
import { isAutoIncomeCategory } from "@/lib/constants";
import { INCLUDE_DEACTIVATED } from "@/lib/deactivate";
import { ensureDesignations } from "@/lib/designations";
import { payModes } from "@/lib/pay-modes";
import { fmtDate, inr } from "@/lib/format";
import { logActivity } from "@/lib/org";
import { can, normalizePermissions, type Action, type Feature, type PermissionSet } from "@/lib/permissions";

const profileSchema = z.object({
  name: zReq("Organization name", 160),
  regNo: zOpt(80),
  tagline: zOpt(160),
  upiId: zOpt(100),
  upiPayeeName: zOpt(120),
  fyStartMonth: z.coerce.number().int().min(1).max(12),
});

export async function saveOrgProfile(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "settings:edit");
  const p = profileSchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  try {
    const v = p.data;
    const data: Record<string, unknown> = {
      name: v.name,
      regNo: v.regNo ?? null,
      tagline: v.tagline ?? null,
      upiId: v.upiId ?? null,
      upiPayeeName: v.upiPayeeName ?? null,
      fyStartMonth: v.fyStartMonth,
    };
    for (const key of ["logo", "banner"] as const) {
      const f = fd.get(key);
      if (isFile(f)) {
        data[`${key}FileId`] = await saveUpload(f, { orgId: org.id, module: key, kind: "image", isPublic: true, by: user.name });
        await deleteUpload(key === "logo" ? org.logoFileId : org.bannerFileId);
      }
    }
    await db.organization.update({ where: { id: org.id }, data });
    await logActivity(org.id, "settings", "Organization profile updated", user.name);
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath(`/o/${slug}`, "layout");
  return { ok: true, message: "Organization profile saved." };
}

const userSchema = z.object({
  name: zReq("Name", 120),
  username: z.string({ error: "Username is required" }).regex(/^[a-z0-9._-]{3,60}$/i, "3–60 letters, numbers, dot, dash or underscore"),
  mobile: z.string().regex(/^\+?[0-9 ]{10,15}$/, "Mobile number must be 10–15 digits").optional(),
  password: z.string().max(100).optional(),
  confirm: z.string().max(100).optional(),
  access: z.enum(["full", "custom"]),
});

/** Permissions ticked in the admin user form: checkboxes named "p" with values like "members:edit". */
function pickedPermissions(fd: FormData): Partial<Record<Feature, Action[]>> {
  const raw: Record<string, string[]> = {};
  for (const v of fd.getAll("p")) {
    const [f, a] = String(v).split(":");
    (raw[f] ??= []).push(a);
  }
  return normalizePermissions(raw) ?? {};
}

async function otherFullAdmins(orgId: number, exceptId: number) {
  const users = await db.orgUser.findMany({ where: { orgId, isActive: true, id: { not: exceptId } }, select: { permissions: true } });
  return users.filter((u) => normalizePermissions(u.permissions) === null).length;
}

export async function saveOrgUser(slug: string, id: number | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user: me, perms: myPerms, isAdmin } = await requireOrgAdmin(slug, id ? "users:edit" : "users:create");
  const p = userSchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const v = p.data;
  if (!id && !v.password) return { error: "Please correct the highlighted fields.", fieldErrors: { password: "Password is required" } };
  if (v.password && v.password.length < 8) return { error: "Please correct the highlighted fields.", fieldErrors: { password: "At least 8 characters" } };
  if (v.password && v.password !== v.confirm) return { error: "Please correct the highlighted fields.", fieldErrors: { confirm: "Passwords do not match" } };

  const existing = id ? await db.orgUser.findFirst({ where: { id, orgId: org.id } }) : null;
  if (id && !existing) return { error: "Admin user not found." };
  const wasFull = existing ? normalizePermissions(existing.permissions) === null : false;
  if (!isAdmin && wasFull) return { error: "Only a full-access administrator can change another full-access administrator." };

  // what the form asks for; your own access can't be changed by yourself (no accidental lock-out)
  let permissions: PermissionSet = v.access === "full" ? null : pickedPermissions(fd);
  if (id === me.id) permissions = normalizePermissions(existing!.permissions);
  else if (!isAdmin) {
    // a limited admin can only hand out what they hold themselves
    if (permissions === null) return { error: "Only a full-access administrator can grant full access." };
    for (const [f, acts] of Object.entries(permissions) as [Feature, Action[]][]) {
      if (acts.some((a) => !can(myPerms, `${f}:${a}`))) return { error: "You can only grant permissions you have yourself." };
    }
  }
  if (id && wasFull && permissions !== null && existing!.isActive && !(await otherFullAdmins(org.id, id))) {
    return { error: "At least one active user must keep full access." };
  }

  const data = {
    name: v.name,
    username: v.username.toLowerCase(),
    mobile: v.mobile?.replace(/\s+/g, "") ?? null,
    role: permissions === null ? ("ORG_ADMIN" as const) : ("VIEWER" as const),
    permissions: permissions === null ? Prisma.DbNull : (permissions as Prisma.InputJsonValue),
    ...(v.password ? { passwordHash: await bcrypt.hash(v.password, 10) } : {}),
  };
  try {
    if (id) await db.orgUser.update({ where: { id }, data });
    else await db.orgUser.create({ data: { ...data, orgId: org.id, passwordHash: data.passwordHash! } });
    await logActivity(org.id, "settings", `Admin user ${id ? "updated" : "created"}: ${v.name}${id && v.password ? " (new password set)" : ""}`, me.name);
  } catch (e) {
    if (isUniqueError(e)) {
      const off = await db.orgUser.findFirst({ where: { orgId: org.id, username: data.username, deactivatedAt: { not: null } }, select: { name: true } });
      return { error: "Please correct the highlighted fields.", fieldErrors: { username: off ? `Used by ${off.name}, a deactivated admin user. Reactivate them from “Show deactivated”, or pick another username.` : "That username is already taken" } };
    }
    return { error: errMsg(e) };
  }
  revalidatePath(`/o/${slug}/admin`, "layout");
  await flash(id ? `${v.name} updated.` : `Admin user ${v.name} created.`);
  redirect(`/o/${slug}/admin/settings?tab=users`);
}

export async function toggleOrgUser(slug: string, fd: FormData) {
  const { org, user: me, isAdmin } = await requireOrgAdmin(slug, "users:edit");
  const id = Number(fd.get("id"));
  if (id === me.id) return;
  const u = await db.orgUser.findFirst({ where: { id, orgId: org.id } });
  if (!u) return gone(slug, "user");
  const full = normalizePermissions(u.permissions) === null;
  if (full && !isAdmin) return void (await flash("Only a full-access administrator can change another full-access administrator.", "error"));
  if (full && u.isActive && !(await otherFullAdmins(org.id, id))) return void (await flash("At least one active user must keep full access.", "error"));
  await db.orgUser.update({ where: { id }, data: { isActive: !u.isActive } });
  await logActivity(org.id, "settings", `Sign-in ${u.isActive ? "disabled" : "enabled"} for admin user ${u.name}`, me.name);
  revalidatePath(`/o/${slug}/admin/settings`);
  await flash(u.isActive ? `${u.name} can no longer sign in.` : `${u.name} can sign in again.`);
}

export async function deleteOrgUser(slug: string, fd: FormData) {
  const { org, user: me, isAdmin } = await requireOrgAdmin(slug, "users:delete");
  const id = Number(fd.get("id"));
  if (id === me.id) return void (await flash("You cannot deactivate your own account.", "error"));
  const u = await db.orgUser.findFirst({ where: { id, orgId: org.id } });
  if (!u) return gone(slug, "user");
  const full = normalizePermissions(u.permissions) === null;
  if (full && !isAdmin) return void (await flash("Only a full-access administrator can deactivate another full-access administrator.", "error"));
  if (full && u.isActive && !(await otherFullAdmins(org.id, id))) return void (await flash("At least one active user must keep full access.", "error"));
  await db.orgUser.update({ where: { id }, data: { deactivatedAt: new Date() } }); // can no longer sign in; kept for the record
  await logActivity(org.id, "settings", `Admin user deactivated: ${u.name}`, me.name);
  revalidatePath(`/o/${slug}/admin/settings`);
  await flash(`${u.name} deactivated. You can reactivate them from “Show deactivated”.`);
}

type MasterKind = "MEMBER" | "INCOME" | "EXPENSE" | "DESIGNATION";
const isAccount = (v: unknown): v is "BANK" | "CASH" => v === "BANK" || v === "CASH";
const isSub = (kind: string) => kind === "INCOME_SUB" || kind === "EXPENSE_SUB";

const cleanName = (kind: string, raw: string) => raw.replace(/\s+/g, " ").trim().slice(0, kind === "DESIGNATION" || kind === "PAYMODE" ? 60 : 80);
const kindLabel = (kind: string) => (kind === "DESIGNATION" ? "designation" : kind === "PAYMODE" ? "payment mode" : isSub(kind) ? "sub category" : "category");

/** Why a name can't be used: an active entry has it, or a deactivated one that can be reactivated. */
async function duplicateMasterData(orgId: number, kind: string, name: string, parentId?: number) {
  const where = { orgId, name, deactivatedAt: { not: null } };
  const off =
    kind === "MEMBER"
      ? await db.memberCategory.findFirst({ where })
      : kind === "DESIGNATION"
        ? await db.committeeDesignation.findFirst({ where })
        : kind === "PAYMODE"
          ? await db.paymentMode.findFirst({ where })
          : isSub(kind)
            ? await db.financeSubCategory.findFirst({ where: { ...where, categoryId: parentId! } })
            : await db.financeCategory.findFirst({ where: { ...where, type: kind as "INCOME" } });
  const what = kindLabel(kind);
  return off ? `A deactivated ${what} named “${name}” exists. Reactivate it from “Show deactivated”.` : `That ${what} already exists.`;
}

async function createMasterData(orgId: number, kind: string, raw: string, parentId?: number, account?: string): Promise<{ id: number; name: string } | { error: string; field?: string }> {
  const name = cleanName(kind, raw);
  if (!name) return { error: "Enter a name.", field: "name" };
  if (isSub(kind)) {
    const parent = await db.financeCategory.findFirst({ where: { id: parentId || 0, orgId, type: kind === "INCOME_SUB" ? "INCOME" : "EXPENSE" } });
    if (!parent) return { error: "Select the category it belongs to.", field: "parentId" };
  }
  try {
    if (kind === "MEMBER") return await db.memberCategory.create({ data: { orgId, name }, select: { id: true, name: true } });
    if (kind === "INCOME" || kind === "EXPENSE") return await db.financeCategory.create({ data: { orgId, type: kind, name }, select: { id: true, name: true } });
    if (isSub(kind)) return await db.financeSubCategory.create({ data: { orgId, categoryId: parentId!, name }, select: { id: true, name: true } });
    if (kind === "DESIGNATION") {
      await ensureDesignations(orgId);
      return await db.committeeDesignation.create({ data: { orgId, name }, select: { id: true, name: true } });
    }
    if (kind === "PAYMODE") {
      if (!isAccount(account)) return { error: "Select where the money goes: Bank or Money in Hand.", field: "account" };
      await payModes(orgId); // the defaults come first
      return await db.paymentMode.create({ data: { orgId, code: `M${randomUUID().slice(0, 13)}`, name, account }, select: { id: true, name: true } });
    }
    return { error: "Invalid category type." };
  } catch (e) {
    if (isUniqueError(e)) {
      return { error: await duplicateMasterData(orgId, kind, name, parentId), field: "name" };
    }
    return { error: errMsg(e) };
  }
}

export async function addCategory(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "masterdata:create");
  const r = await createMasterData(org.id, String(fd.get("kind")), String(fd.get("name") ?? ""), Number(fd.get("parentId")) || undefined, String(fd.get("account") ?? ""));
  if ("error" in r) return { error: r.error, fieldErrors: r.field ? { [r.field]: r.error } : undefined };
  await logActivity(org.id, "settings", `Master data added: ${r.name}`, user.name);
  revalidatePath(`/o/${slug}/admin/settings`);
  return { ok: true, message: `Added “${r.name}”.` };
}

/** The "+" pop-ups in the member and committee forms: saves to Master Data and returns the new entry. */
export async function quickAddMasterData(slug: string, kind: MasterKind, name: string): Promise<{ id: number; name: string } | { error: string }> {
  const { org, user } = await requireOrgAdmin(slug, "masterdata:create");
  const r = await createMasterData(org.id, kind, name);
  if (!("error" in r)) {
    await logActivity(org.id, "settings", `Master data added: ${r.name}`, user.name);
    revalidatePath(`/o/${slug}/admin/settings`);
  }
  return r;
}

/** Renames a category, sub category or designation; a sub category no entry uses can also move to another category. */
export async function updateCategory(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "masterdata:edit");
  const kind = String(fd.get("kind"));
  const id = Number(fd.get("id")) || 0;
  const name = cleanName(kind, String(fd.get("name") ?? ""));
  const what = kindLabel(kind);
  if (!["MEMBER", "INCOME", "EXPENSE", "INCOME_SUB", "EXPENSE_SUB", "DESIGNATION", "PAYMODE"].includes(kind)) return { error: "Invalid category type." };
  if (!name) return { fieldErrors: { name: "Enter a name." }, error: "Enter a name." };
  const missing = { error: `This ${what} is no longer available. Refresh the page.` };
  const where = { id, orgId: org.id, deactivatedAt: null };
  let old: string;
  let parentId: number | undefined;
  try {
    if (kind === "MEMBER") {
      const c = await db.memberCategory.findFirst({ where });
      if (!c) return missing;
      old = c.name;
      await db.memberCategory.update({ where: { id }, data: { name } });
    } else if (kind === "DESIGNATION") {
      const d = await db.committeeDesignation.findFirst({ where });
      if (!d) return missing;
      old = d.name;
      // committees and meeting invitations store the designation's name: rename it there too
      await db.$transaction([
        db.committeeDesignation.update({ where: { id }, data: { name } }),
        db.committeeMember.updateMany({ where: { designation: d.name, committee: { orgId: org.id } }, data: { designation: name } }),
        db.meetingInvitee.updateMany({ where: { designation: d.name, meeting: { orgId: org.id } }, data: { designation: name } }),
      ]);
    } else if (kind === "PAYMODE") {
      const m = await db.paymentMode.findFirst({ where });
      if (!m) return missing;
      old = m.name;
      const account = fd.get("account");
      if (!isAccount(account)) return { error: "Select where the money goes: Bank or Money in Hand.", fieldErrors: { account: "Select one" } };
      // recorded entries keep their place in the balances, so the account is fixed once the mode is used
      if (account !== m.account && (await db.transaction.count({ where: { orgId: org.id, mode: m.code, ...INCLUDE_DEACTIVATED } })))
        return { error: "Entries use this payment mode, so it can’t move between Bank and Money in Hand. You can still rename it, or add a new mode." };
      await db.paymentMode.update({ where: { id }, data: { name, account } });
    } else if (isSub(kind)) {
      const type = kind === "INCOME_SUB" ? "INCOME" : "EXPENSE";
      const s = await db.financeSubCategory.findFirst({ where: { ...where, category: { type } } });
      if (!s) return missing;
      old = s.name;
      parentId = Number(fd.get("parentId")) || s.categoryId;
      if (parentId !== s.categoryId) {
        if (!(await db.financeCategory.findFirst({ where: { id: parentId, orgId: org.id, type } }))) return { fieldErrors: { parentId: "Select the category it belongs to." }, error: "Select the category it belongs to." };
        // its entries keep their own category, which would no longer match
        if (await db.transaction.count({ where: { subCategoryId: id, ...INCLUDE_DEACTIVATED } })) return { error: "Entries use this sub category, so it can’t move to another category. You can still rename it." };
      }
      await db.financeSubCategory.update({ where: { id }, data: { name, categoryId: parentId } });
    } else {
      const c = await db.financeCategory.findFirst({ where: { ...where, type: kind as "INCOME" } });
      if (!c) return missing;
      if (kind === "INCOME" && isAutoIncomeCategory(c.name)) return { error: `“${c.name}” is used by automatic income entries, so its name can’t be changed.` };
      old = c.name;
      await db.financeCategory.update({ where: { id }, data: { name } });
    }
  } catch (e) {
    if (isUniqueError(e)) {
      const error = await duplicateMasterData(org.id, kind, name, parentId);
      return { fieldErrors: { name: error }, error };
    }
    return { error: errMsg(e) };
  }
  const label = what[0].toUpperCase() + what.slice(1);
  await logActivity(org.id, "settings", old === name ? `${label} updated: ${name}` : `${label} renamed: ${old} → ${name}`, user.name);
  revalidatePath(`/o/${slug}`, "layout");
  return { ok: true, message: `${label} updated.` };
}

/** Deactivates a category or designation. It stays on the records that already use it; new forms no longer offer it. */
export async function deleteCategory(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "masterdata:delete");
  const id = Number(fd.get("id"));
  const kind = String(fd.get("kind"));
  const off = { deactivatedAt: new Date() };
  const where = { id, orgId: org.id, deactivatedAt: null };
  const pick = { where, select: { name: true } };
  const item = kind === "MEMBER" ? await db.memberCategory.findFirst(pick) : kind === "DESIGNATION" ? await db.committeeDesignation.findFirst(pick) : kind === "PAYMODE" ? await db.paymentMode.findFirst(pick) : isSub(kind) ? await db.financeSubCategory.findFirst(pick) : await db.financeCategory.findFirst(pick);
  if (!item) return gone(slug, "item");
  if (kind === "PAYMODE" && (await db.paymentMode.count({ where: { orgId: org.id } })) < 2) return flash("At least one payment mode must stay active, or no payment could be recorded.", "error");
  if (kind === "MEMBER") await db.memberCategory.updateMany({ where, data: off });
  else if (kind === "DESIGNATION") await db.committeeDesignation.updateMany({ where, data: off });
  else if (kind === "PAYMODE") await db.paymentMode.updateMany({ where, data: off });
  else if (isSub(kind)) await db.financeSubCategory.updateMany({ where, data: off });
  else await db.financeCategory.updateMany({ where, data: off });
  const what = kind === "DESIGNATION" ? "Designation" : kind === "PAYMODE" ? "Payment mode" : isSub(kind) ? "Sub category" : "Category";
  await logActivity(org.id, "settings", `${what} deactivated: ${item.name}`, user.name);
  await flash(`${what} deactivated. You can reactivate it from “Show deactivated”.`);
  revalidatePath(`/o/${slug}/admin/settings`);
}

export async function saveOpeningBalance(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "settings:edit");
  const p = z
    .object({ fyStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), bank: zMoney("Bank balance"), cash: zMoney("Cash in hand") })
    .safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const fyStart = new Date(`${p.data.fyStart}T00:00:00.000Z`);
  await db.openingBalance.upsert({
    where: { orgId_fyStart: { orgId: org.id, fyStart } },
    update: { bank: p.data.bank, cash: p.data.cash },
    create: { orgId: org.id, fyStart, bank: p.data.bank, cash: p.data.cash },
  });
  await logActivity(org.id, "finance", `Opening balance saved for the year from ${fmtDate(fyStart)}: bank ${inr(p.data.bank)}, cash ${inr(p.data.cash)}`, user.name);
  revalidatePath(`/o/${slug}/admin`, "layout");
  return { ok: true, message: "Opening balance saved." };
}

/** Settings › Member App: shows or hides the ledger in the member app. */
export async function setLedgerVisible(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "settings:edit");
  const on = fd.get("enabled") === "1";
  if (on !== org.ledgerVisibleToMembers) {
    await db.organization.update({ where: { id: org.id }, data: { ledgerVisibleToMembers: on } });
    await logActivity(org.id, "settings", `Ledger ${on ? "shown to" : "hidden from"} members in the app`, user.name);
  }
  revalidatePath(`/o/${slug}`, "layout");
  await flash(on ? "The ledger is now shown in the member app." : "The ledger is now hidden from the member app.");
}

/** Settings › Notifications: turns push notifications on or off for the whole club (devices stay registered). */
export async function setPushEnabled(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "settings:edit");
  const on = fd.get("enabled") === "1";
  if (on !== org.pushEnabled) {
    await db.organization.update({ where: { id: org.id }, data: { pushEnabled: on } });
    await logActivity(org.id, "settings", `Push notifications turned ${on ? "on" : "off"} for all members`, user.name);
  }
  revalidatePath(`/o/${slug}`, "layout");
  await flash(on ? "Push notifications are on for all members." : "Push notifications are off. Members get no alerts until you turn them on again.");
}
