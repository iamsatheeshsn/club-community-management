"use server";

import { flash } from "@/lib/flash";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, isUniqueError, zMoney, zOpt, zReq, type ActionResult } from "@/lib/action";
import { deleteUpload, isFile, saveUpload } from "@/lib/storage";
import { ensureDesignations } from "@/lib/designations";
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
      ledgerVisibleToMembers: fd.get("ledgerVisibleToMembers") === "on",
    };
    for (const key of ["logo", "banner"] as const) {
      const f = fd.get(key);
      if (isFile(f)) {
        data[`${key}FileId`] = await saveUpload(f, { orgId: org.id, module: key, kind: "image", isPublic: true, by: user.name });
        await deleteUpload(key === "logo" ? org.logoFileId : org.bannerFileId);
      }
    }
    await db.organization.update({ where: { id: org.id }, data });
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
  } catch (e) {
    if (isUniqueError(e)) return { error: "Please correct the highlighted fields.", fieldErrors: { username: "That username is already taken" } };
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
  if (!u) return;
  const full = normalizePermissions(u.permissions) === null;
  if (full && !isAdmin) return void (await flash("Only a full-access administrator can change another full-access administrator.", "error"));
  if (full && u.isActive && !(await otherFullAdmins(org.id, id))) return void (await flash("At least one active user must keep full access.", "error"));
  await db.orgUser.update({ where: { id }, data: { isActive: !u.isActive } });
  revalidatePath(`/o/${slug}/admin/settings`);
  await flash(u.isActive ? `${u.name} deactivated.` : `${u.name} activated.`);
}

export async function deleteOrgUser(slug: string, fd: FormData) {
  const { org, user: me, isAdmin } = await requireOrgAdmin(slug, "users:delete");
  const id = Number(fd.get("id"));
  if (id === me.id) return void (await flash("You cannot delete your own account.", "error"));
  const u = await db.orgUser.findFirst({ where: { id, orgId: org.id } });
  if (!u) return;
  const full = normalizePermissions(u.permissions) === null;
  if (full && !isAdmin) return void (await flash("Only a full-access administrator can delete another full-access administrator.", "error"));
  if (full && u.isActive && !(await otherFullAdmins(org.id, id))) return void (await flash("At least one active user must keep full access.", "error"));
  await db.orgUser.delete({ where: { id } });
  revalidatePath(`/o/${slug}/admin/settings`);
  await flash(`${u.name} deleted.`);
}

type MasterKind = "MEMBER" | "INCOME" | "EXPENSE" | "DESIGNATION";

async function createMasterData(orgId: number, kind: string, raw: string): Promise<{ id: number; name: string } | { error: string }> {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, kind === "DESIGNATION" ? 60 : 80);
  if (!name) return { error: "Enter a name." };
  const what = kind === "DESIGNATION" ? "designation" : "category";
  try {
    if (kind === "MEMBER") return await db.memberCategory.create({ data: { orgId, name }, select: { id: true, name: true } });
    if (kind === "INCOME" || kind === "EXPENSE") return await db.financeCategory.create({ data: { orgId, type: kind, name }, select: { id: true, name: true } });
    if (kind === "DESIGNATION") {
      await ensureDesignations(orgId);
      return await db.committeeDesignation.create({ data: { orgId, name }, select: { id: true, name: true } });
    }
    return { error: "Invalid category type." };
  } catch (e) {
    if (isUniqueError(e)) return { error: `That ${what} already exists.` };
    return { error: errMsg(e) };
  }
}

export async function addCategory(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org } = await requireOrgAdmin(slug, "masterdata:create");
  const r = await createMasterData(org.id, String(fd.get("kind")), String(fd.get("name") ?? ""));
  if ("error" in r) return { error: r.error };
  revalidatePath(`/o/${slug}/admin/settings`);
  return { ok: true, message: `Added “${r.name}”.` };
}

/** The "+" pop-ups in the member and committee forms: saves to Master Data and returns the new entry. */
export async function quickAddMasterData(slug: string, kind: MasterKind, name: string): Promise<{ id: number; name: string } | { error: string }> {
  const { org } = await requireOrgAdmin(slug, "masterdata:create");
  const r = await createMasterData(org.id, kind, name);
  if (!("error" in r)) revalidatePath(`/o/${slug}/admin/settings`);
  return r;
}

export async function deleteCategory(slug: string, fd: FormData) {
  const { org } = await requireOrgAdmin(slug, "masterdata:delete");
  const id = Number(fd.get("id"));
  const kind = String(fd.get("kind"));
  if (kind === "MEMBER") {
    await db.memberCategory.deleteMany({ where: { id, orgId: org.id } });
    await flash("Category deleted.");
  } else if (kind === "DESIGNATION") {
    // committee members keep the designation text they already have
    await db.committeeDesignation.deleteMany({ where: { id, orgId: org.id } });
    await flash("Designation deleted.");
  } else {
    const used = await db.transaction.count({ where: { categoryId: id, orgId: org.id } });
    if (!used) await db.financeCategory.deleteMany({ where: { id, orgId: org.id } });
    await flash(used ? `This category is used by ${used} finance entr${used === 1 ? "y" : "ies"} and can't be deleted.` : "Category deleted.", used ? "error" : "success");
  }
  revalidatePath(`/o/${slug}/admin/settings`);
}

export async function saveOpeningBalance(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org } = await requireOrgAdmin(slug, "settings:edit");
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
  revalidatePath(`/o/${slug}/admin`, "layout");
  return { ok: true, message: "Opening balance saved." };
}
