"use server";

import { gone } from "@/lib/gone";
import { flash } from "@/lib/flash";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, isUniqueError, zDate, zOpt, zReq, type ActionResult } from "@/lib/action";
import { accountForMode } from "@/lib/domain";
import { inr, parseDateInput } from "@/lib/format";
import { logActivity } from "@/lib/org";
import { deleteUpload, isFile, saveUpload } from "@/lib/storage";

const schema = z.object({
  refNo: zReq("Reference number", 40),
  date: zDate("Date"),
  categoryId: z.coerce.number({ error: "Select a category" }).int().positive("Select a category"),
  party: zReq("Name", 160),
  amount: z.coerce.number({ error: "Enter an amount" }).positive("Amount must be greater than zero").max(99999999),
  mode: z.enum(["CASH", "UPI", "GPAY", "BANK", "CHEQUE"], { error: "Select a payment mode" }),
  description: zOpt(4000),
});

export async function saveTransaction(slug: string, type: "INCOME" | "EXPENSE", id: number | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, id ? "finance:edit" : "finance:create");
  const p = schema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const v = p.data;
  if (type === "EXPENSE" && !v.description) return { error: "Description is required for expenses.", fieldErrors: { description: "Required" } };
  const cat = await db.financeCategory.findFirst({ where: { id: v.categoryId, orgId: org.id, type } });
  if (!cat) return { error: "Invalid category.", fieldErrors: { categoryId: "Invalid" } };
  const data = {
    refNo: v.refNo,
    date: parseDateInput(v.date)!,
    categoryId: v.categoryId,
    party: v.party,
    amount: v.amount,
    mode: v.mode,
    account: accountForMode(v.mode),
    description: v.description ?? null,
  };
  try {
    let txnId = id;
    if (id) {
      const existing = await db.transaction.findFirst({ where: { id, orgId: org.id, type } });
      if (!existing) return { error: "Record not found." };
      if (existing.source !== "MANUAL") return { error: "This entry was created automatically from a member payment. Change it from Membership Fees or Events." };
      await db.transaction.update({ where: { id }, data });
      await logActivity(org.id, type === "INCOME" ? "payment" : "finance", `${type === "INCOME" ? "Income" : "Expense"} ${v.refNo} updated: ${cat.name} ${inr(v.amount)} (${v.party})`, user.name);
    } else {
      txnId = (await db.transaction.create({ data: { ...data, orgId: org.id, type, source: "MANUAL", createdBy: user.name } })).id;
      await logActivity(org.id, type === "INCOME" ? "payment" : "finance", `${type === "INCOME" ? "Income" : "Expense"} recorded: ${cat.name} ${inr(v.amount)} (${v.party})`, user.name);
    }
    const file = fd.get("attachment");
    if (isFile(file)) {
      const old = await db.transaction.findUnique({ where: { id: txnId! }, select: { attachmentFileId: true } });
      const fileId = await saveUpload(file, { orgId: org.id, module: "finance", kind: "doc", by: user.name });
      await db.transaction.update({ where: { id: txnId! }, data: { attachmentFileId: fileId } });
      await deleteUpload(old?.attachmentFileId);
    }
  } catch (e) {
    if (isUniqueError(e)) {
      const label = type === "INCOME" ? "Receipt" : "Voucher";
      const off = await db.transaction.findFirst({ where: { orgId: org.id, type, refNo: v.refNo, deactivatedAt: { not: null } }, select: { id: true } });
      return off
        ? { error: `${label} number ${v.refNo} belongs to a deactivated entry. Use another number, or reactivate that entry from “Show deactivated”.`, fieldErrors: { refNo: "Used by a deactivated entry" } }
        : { error: `${label} number already exists.`, fieldErrors: { refNo: "Already used" } };
    }
    return { error: errMsg(e) };
  }
  revalidatePath(`/o/${slug}/admin/finance`, "layout");
  await flash(id ? "Entry updated." : `${type === "INCOME" ? "Income" : "Expense"} added.`);
  redirect(`/o/${slug}/admin/finance/${type === "INCOME" ? "income" : "expense"}`);
}

/** Deactivates a manual entry: it stays in the database (with its attachment) but leaves the totals and reports. */
export async function deleteTransaction(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "finance:delete");
  const t = await db.transaction.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id } });
  if (!t || t.source !== "MANUAL") return gone(slug, "entry");
  await db.transaction.update({ where: { id: t.id }, data: { deactivatedAt: new Date() } });
  await logActivity(org.id, t.type === "INCOME" ? "payment" : "finance", `${t.type === "INCOME" ? "Income" : "Expense"} ${t.refNo} deactivated: ${inr(t.amount)} (${t.party})`, user.name);
  revalidatePath(`/o/${slug}/admin/finance`, "layout");
  await flash(`Entry ${t.refNo} deactivated. You can reactivate it from “Show deactivated”.`);
}
