"use server";

import { gone } from "@/lib/gone";
import { flash } from "@/lib/flash";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSuper } from "@/lib/auth/session";
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES, DEFAULT_PAY_MODES } from "@/lib/constants";
import { errMsg, fieldErrors, formObject, isUniqueError, zDate, zMoney, zOpt, zReq, type ActionResult } from "@/lib/action";
import { fyRange } from "@/lib/domain";
import { parseDateInput, todayUTC } from "@/lib/format";
import { deleteUpload, isFile, saveUpload } from "@/lib/storage";

const orgSchema = z
  .object({
    name: zReq("Organization name", 160),
    slug: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/, "Use lowercase letters, numbers and dashes"),
    regNo: zOpt(80),
    monthlyAmount: zMoney("Monthly amount"),
    startDate: zDate("Start date"),
    endDate: zDate("End date"),
    upiId: zOpt(100),
    adminUsername: z.string().max(60).optional(),
    adminName: z.string().max(120).optional(),
    adminPassword: z.string().max(100).optional(),
  })
  .refine((v) => v.endDate >= v.startDate, { message: "End date must be after start date", path: ["endDate"] });

export async function saveOrganization(id: number | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requireSuper();
  const parsed = orgSchema.safeParse(formObject(fd));
  if (!parsed.success) return fieldErrors(parsed.error);
  const v = parsed.data;
  if (!id && (!v.adminUsername || !v.adminPassword || v.adminPassword.length < 8)) {
    return { error: "Provide the first admin's username and a password of at least 8 characters.", fieldErrors: { adminPassword: "Min 8 characters" } };
  }
  try {
    const data = {
      name: v.name,
      regNo: v.regNo ?? null,
      monthlyAmount: v.monthlyAmount,
      startDate: parseDateInput(v.startDate)!,
      endDate: parseDateInput(v.endDate)!,
      upiId: v.upiId ?? null,
    };
    let orgId = id;
    if (id) {
      await db.organization.update({ where: { id }, data });
    } else {
      const org = await db.organization.create({
        data: {
          ...data,
          slug: v.slug,
          upiPayeeName: v.name,
          users: {
            create: { username: v.adminUsername!, name: v.adminName || "Administrator", passwordHash: await bcrypt.hash(v.adminPassword!, 10), role: "ORG_ADMIN" },
          },
          categories: { create: [{ name: "Full Member" }, { name: "Associate Member" }] },
          financeCategories: {
            create: [
              ...DEFAULT_INCOME_CATEGORIES.map((name) => ({ type: "INCOME" as const, name })),
              ...DEFAULT_EXPENSE_CATEGORIES.map((name) => ({ type: "EXPENSE" as const, name })),
            ],
          },
          paymentModes: { create: DEFAULT_PAY_MODES.map((m, i) => ({ ...m, sortOrder: (i + 1) * 10 })) },
          openingBalances: { create: { fyStart: fyRange(todayUTC()).start, bank: 0, cash: 0 } },
        },
      });
      orgId = org.id;
    }
    const logo = fd.get("logo");
    if (isFile(logo)) {
      const old = await db.organization.findUnique({ where: { id: orgId! }, select: { logoFileId: true } });
      const fileId = await saveUpload(logo, { orgId: orgId!, module: "logo", kind: "image", isPublic: true, by: s.name });
      await db.organization.update({ where: { id: orgId! }, data: { logoFileId: fileId } });
      await deleteUpload(old?.logoFileId);
    }
  } catch (e) {
    if (isUniqueError(e)) return { error: "That URL slug is already used by another organization.", fieldErrors: { slug: "Already taken" } };
    return { error: errMsg(e) };
  }
  revalidatePath("/admin/organizations");
  await flash(id ? "Organization updated." : "Organization created.");
  redirect(id ? `/admin/organizations/${id}` : "/admin/organizations");
}

export async function toggleOrganization(fd: FormData) {
  await requireSuper();
  const id = Number(fd.get("id"));
  const org = await db.organization.findUnique({ where: { id } });
  if (!org) return gone(null, "organization");
  await db.organization.update({ where: { id }, data: { isActive: !org.isActive } });
  revalidatePath("/admin/organizations");
  revalidatePath(`/admin/organizations/${id}`);
  await flash(org.isActive ? `${org.name} deactivated.` : `${org.name} activated.`);
}

const paySchema = z.object({
  orgId: z.coerce.number().int().positive(),
  month: z.string().regex(/^\d{4}-\d{2}$/, "Select a month"),
  amount: zMoney("Amount"),
  paidOn: zDate("Payment date"),
  mode: z.enum(["CASH", "UPI", "GPAY", "BANK", "CHEQUE"]),
  reference: zOpt(100),
  notes: zOpt(255),
});

export async function markSubscriptionPaid(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const s = await requireSuper();
  const p = paySchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const v = p.data;
  const month = new Date(`${v.month}-01T00:00:00.000Z`);
  const data = { amount: v.amount, paidOn: parseDateInput(v.paidOn)!, mode: v.mode, reference: v.reference ?? null, notes: v.notes ?? null, recordedBy: s.name };
  await db.subscriptionPayment.upsert({
    where: { orgId_month: { orgId: v.orgId, month } },
    update: { ...data, deactivatedAt: null }, // recording a month again replaces a deactivated record of it
    create: { orgId: v.orgId, month, ...data },
  });
  revalidatePath("/admin/subscriptions");
  return { ok: true, message: "Payment recorded." };
}

export async function undoSubscriptionPayment(fd: FormData) {
  await requireSuper();
  // kept in the database, left out of the totals; recording the month again brings it back
  await db.subscriptionPayment.updateMany({ where: { id: Number(fd.get("id")), deactivatedAt: null }, data: { deactivatedAt: new Date() } });
  revalidatePath("/admin/subscriptions");
  await flash("Payment deactivated. Record the month again to restore it.");
}

export async function resetOrgUserPassword(_: ActionResult, fd: FormData): Promise<ActionResult> {
  await requireSuper();
  const id = Number(fd.get("userId"));
  const pw = String(fd.get("password") ?? "");
  if (pw.length < 8) return { error: "Temporary password must be at least 8 characters." };
  await db.orgUser.update({ where: { id }, data: { passwordHash: await bcrypt.hash(pw, 10), isActive: true } });
  return { ok: true, message: "Password reset. Share the temporary password with the admin securely." };
}
