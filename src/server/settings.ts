"use server";

import { flash } from "@/lib/flash";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, isUniqueError, zMoney, zOpt, zReq, type ActionResult } from "@/lib/action";
import { deleteUpload, isFile, saveUpload } from "@/lib/storage";

const profileSchema = z.object({
  name: zReq("Organization name", 160),
  regNo: zOpt(80),
  tagline: zOpt(160),
  upiId: zOpt(100),
  upiPayeeName: zOpt(120),
  fyStartMonth: z.coerce.number().int().min(1).max(12),
});

export async function saveOrgProfile(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "settings:write");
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
  username: z.string().regex(/^[a-z0-9._-]{3,60}$/i, "3–60 letters, numbers, dot, dash or underscore"),
  role: z.enum(["ORG_ADMIN", "TREASURER", "SECRETARY", "VIEWER"]),
  password: z.string().max(100).optional(),
});

export async function saveOrgUser(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user: me } = await requireOrgAdmin(slug, "users:write");
  const id = Number(fd.get("id")) || null;
  const p = userSchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const v = p.data;
  if (!id && (!v.password || v.password.length < 8)) return { error: "Password must be at least 8 characters." };
  if (v.password && v.password.length < 8) return { error: "Password must be at least 8 characters." };
  if (id === me.id && v.role !== "ORG_ADMIN") return { error: "You cannot remove your own admin role." };
  try {
    const pw = v.password ? { passwordHash: await bcrypt.hash(v.password, 10) } : {};
    if (id) {
      const r = await db.orgUser.updateMany({ where: { id, orgId: org.id }, data: { name: v.name, username: v.username, role: v.role, ...pw } });
      if (!r.count) return { error: "User not found." };
    } else {
      await db.orgUser.create({ data: { orgId: org.id, name: v.name, username: v.username, role: v.role, passwordHash: pw.passwordHash! } });
    }
  } catch (e) {
    if (isUniqueError(e)) return { error: "That username is already taken." };
    return { error: errMsg(e) };
  }
  revalidatePath(`/o/${slug}/admin/settings`);
  return { ok: true, message: id ? "User updated." : "User created." };
}

export async function toggleOrgUser(slug: string, fd: FormData) {
  const { org, user: me } = await requireOrgAdmin(slug, "users:write");
  const id = Number(fd.get("id"));
  if (id === me.id) return;
  const u = await db.orgUser.findFirst({ where: { id, orgId: org.id } });
  if (!u) return;
  await db.orgUser.update({ where: { id }, data: { isActive: !u.isActive } });
  revalidatePath(`/o/${slug}/admin/settings`);
  await flash(u.isActive ? `${u.name} deactivated.` : `${u.name} activated.`);
}

export async function addCategory(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org } = await requireOrgAdmin(slug, "settings:write");
  const kind = String(fd.get("kind"));
  const name = String(fd.get("name") ?? "").trim().slice(0, 80);
  if (!name) return { error: "Enter a name." };
  try {
    if (kind === "MEMBER") await db.memberCategory.create({ data: { orgId: org.id, name } });
    else if (kind === "INCOME" || kind === "EXPENSE") await db.financeCategory.create({ data: { orgId: org.id, type: kind, name } });
    else return { error: "Invalid category type." };
  } catch (e) {
    if (isUniqueError(e)) return { error: "That category already exists." };
    return { error: errMsg(e) };
  }
  revalidatePath(`/o/${slug}/admin/settings`);
  return { ok: true, message: `Added “${name}”.` };
}

export async function deleteCategory(slug: string, fd: FormData) {
  const { org } = await requireOrgAdmin(slug, "settings:write");
  const id = Number(fd.get("id"));
  const kind = String(fd.get("kind"));
  if (kind === "MEMBER") {
    await db.memberCategory.deleteMany({ where: { id, orgId: org.id } });
    await flash("Category deleted.");
  } else {
    const used = await db.transaction.count({ where: { categoryId: id, orgId: org.id } });
    if (!used) await db.financeCategory.deleteMany({ where: { id, orgId: org.id } });
    await flash(used ? `This category is used by ${used} finance entr${used === 1 ? "y" : "ies"} and can't be deleted.` : "Category deleted.", used ? "error" : "success");
  }
  revalidatePath(`/o/${slug}/admin/settings`);
}

export async function saveOpeningBalance(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org } = await requireOrgAdmin(slug, "finance:write");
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
