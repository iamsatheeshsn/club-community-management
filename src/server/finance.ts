"use server";

import { gone } from "@/lib/gone";
import { flash } from "@/lib/flash";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, isUniqueError, zDate, zOpt, zReq, type ActionResult } from "@/lib/action";
import { INCLUDE_DEACTIVATED } from "@/lib/deactivate";
import { feeMatch, isMembershipFee } from "@/lib/fee-match";
import { thankForFee } from "@/lib/fees";
import { dateInput, inr, parseDateInput } from "@/lib/format";
import { releaseSource, syncSource } from "@/lib/income-source";
import { logActivity } from "@/lib/org";
import { isModeAllowed, modeAccount } from "@/lib/pay-modes";
import { deleteUpload, isFile, saveUpload } from "@/lib/storage";

type T = "INCOME" | "EXPENSE";
const word = (type: T) => (type === "INCOME" ? "Income" : "Expense");
const logKind = (type: T) => (type === "INCOME" ? "payment" : "finance");

/** What can be changed on every entry, also on one added by a fee, contribution or event payment. */
const common = {
  refNo: zReq("Reference number", 40),
  date: zDate("Date"),
  categoryId: z.coerce.number({ error: "Select a category" }).int().positive("Select a category"),
  subCategoryId: z.coerce.number({ error: "Select a sub category" }).int().positive("Select a sub category").optional(),
  mode: zReq("Payment mode", 20),
  description: zOpt(4000),
  /** Income only: who took the money, when it was not paid directly to the club. */
  receivedBy: zOpt(160),
};
const autoSchema = z.object(common);
const schema = z.object({
  ...common,
  isMember: z.string().optional(),
  memberId: z.coerce.number({ error: "Select a member" }).int().positive("Select a member").optional(),
  party: z.string().max(160).optional(),
  amount: z.coerce.number({ error: "Enter an amount" }).positive("Amount must be greater than zero").max(99999999),
});

const noMode: ActionResult = { error: "Select the payment mode.", fieldErrors: { mode: "Select a mode" } };

/** Somebody else recorded the same fee between our check and our save. */
class FeeTaken extends Error {}

export async function saveTransaction(slug: string, type: T, id: number | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, id ? "finance:edit" : "finance:create");
  const existing = id ? await db.transaction.findFirst({ where: { id, orgId: org.id, type } }) : null;
  if (id && !existing) return { error: "Record not found." };
  const by = user.name;
  let txnId: number;

  try {
    if (existing && existing.source !== "MANUAL") {
      // The payment behind this entry decides its member and amount; the rest can be corrected here.
      const p = autoSchema.safeParse(formObject(fd));
      if (!p.success) return fieldErrors(p.error);
      const v = p.data;
      const cat = await findCategory(org.id, type, v.categoryId, existing.categoryId);
      if (!cat) return { error: "Invalid category.", fieldErrors: { categoryId: "Invalid" } };
      // another payment under Membership Fee would look like a fee without settling the member's fee
      if (cat.id !== existing.categoryId && existing.source !== "MEMBERSHIP_FEE" && isMembershipFee(cat.name))
        return { error: "This payment is not a membership fee. Choose another category.", fieldErrors: { categoryId: "Choose another category" } };
      if (!(await checkSub(v.subCategoryId, cat.id, existing.subCategoryId))) return { error: "Invalid sub category.", fieldErrors: { subCategoryId: "Select a sub category of this category" } };
      if (!(await isModeAllowed(org.id, v.mode, existing?.mode))) return noMode;
      const receivedBy = type === "INCOME" ? (v.receivedBy ?? null) : null;
      const date = parseDateInput(v.date)!;
      await db.transaction.update({
        where: { id: existing.id },
        data: { refNo: v.refNo, date, categoryId: cat.id, subCategoryId: v.subCategoryId ?? null, mode: v.mode, account: await modeAccount(org.id, v.mode), receivedBy, description: v.description ?? null },
      });
      await syncSource(existing, existing, { date, mode: v.mode });
      await logActivity(org.id, logKind(type), `${word(type)} ${v.refNo} updated: ${cat.name} ${inr(existing.amount)} (${existing.party})`, by);
      txnId = existing.id;
    } else {
      const p = schema.safeParse(formObject(fd));
      if (!p.success) return fieldErrors(p.error);
      const v = p.data;
      if (type === "EXPENSE" && !v.description) return { error: "Description is required for expenses.", fieldErrors: { description: "Required" } };
      const keepsCategory = existing?.categoryId === v.categoryId;
      const cat = await findCategory(org.id, type, v.categoryId, existing?.categoryId);
      if (!cat) return { error: "Invalid category.", fieldErrors: { categoryId: "Invalid" } };
      if (!(await checkSub(v.subCategoryId, cat.id, existing?.subCategoryId))) return { error: "Invalid sub category.", fieldErrors: { subCategoryId: "Select a sub category of this category" } };

      const feeIncome = type === "INCOME" && isMembershipFee(cat.name);
      const fromMember = type === "INCOME" && (feeIncome || v.isMember === "on");
      const member = fromMember && v.memberId ? await db.member.findFirst({ where: { id: v.memberId, orgId: org.id } }) : null;
      if (fromMember && !member) return { error: "Select the member this income came from.", fieldErrors: { memberId: "Select a member" } };
      if (!fromMember && !v.party) return { error: "Please correct the highlighted fields.", fieldErrors: { party: "Name is required" } };
      if (!(await isModeAllowed(org.id, v.mode, existing?.mode))) return noMode;
      const receivedBy = type === "INCOME" ? (v.receivedBy ?? null) : null;

      const date = parseDateInput(v.date)!;
      // Membership fee income settles the member's fee for that year, so it is never asked for (or added) twice.
      let settle: { planId: number; planName: string; feeId?: number; due: number } | null = null;
      if (feeIncome && member) {
        const plan = await db.feePlan.findFirst({ where: { orgId: org.id, periodStart: { lte: date }, periodEnd: { gte: date } }, orderBy: { periodStart: "desc" } });
        const fee = plan ? await db.memberFee.findFirst({ where: { orgId: org.id, memberId: member.id, feePlanId: plan.id, ...INCLUDE_DEACTIVATED } }) : null;
        const match = feeMatch(
          plan ? { id: plan.id, name: plan.name, start: dateInput(plan.periodStart), end: dateInput(plan.periodEnd), amount: Number(plan.amount) } : undefined,
          fee ? { status: fee.deactivatedAt ? "OFF" : fee.status, amount: Number(fee.amount) } : undefined,
          v.amount,
        );
        const unchanged = !!existing && existing.memberId === member.id && keepsCategory;
        if (match.kind === "paid" && !unchanged)
          return { error: `${member.name} has already paid ${plan!.name}. For any other payment, choose a different category.`, fieldErrors: { memberId: "Fee already paid for this year" } };
        if (match.kind === "settles") settle = { planId: plan!.id, planName: plan!.name, feeId: fee?.id, due: match.due };
      }

      const data = {
        refNo: v.refNo,
        date,
        categoryId: cat.id,
        subCategoryId: v.subCategoryId ?? null,
        memberId: member?.id ?? null,
        party: member ? `${member.name} (${member.membershipCode})` : v.party!,
        amount: v.amount,
        mode: v.mode,
        account: await modeAccount(org.id, v.mode),
        receivedBy,
        description: v.description ?? settle?.planName ?? null,
      };
      const saved = await db.$transaction(async (tx) => {
        const t = existing
          ? await tx.transaction.update({ where: { id: existing.id }, data })
          : await tx.transaction.create({ data: { ...data, orgId: org.id, type, source: "MANUAL", createdBy: by } });
        if (!settle || !member) return { id: t.id, fee: null };
        const paid = { status: "PAID" as const, paidOn: date, mode: v.mode, reference: null, transactionId: t.id };
        let feeId = settle.feeId;
        if (feeId) {
          const claimed = await tx.memberFee.updateMany({ where: { id: feeId, status: "UNPAID", deactivatedAt: null }, data: paid });
          if (!claimed.count) throw new FeeTaken();
        } else {
          try {
            feeId = (await tx.memberFee.create({ data: { orgId: org.id, memberId: member.id, feePlanId: settle.planId, amount: settle.due, ...paid } })).id;
          } catch (e) {
            throw isUniqueError(e) ? new FeeTaken() : e;
          }
        }
        await tx.transaction.update({ where: { id: t.id }, data: { source: "MEMBERSHIP_FEE", sourceId: feeId } });
        return { id: t.id, fee: { id: feeId, memberId: member.id, amount: settle.due } };
      });
      txnId = saved.id;
      if (saved.fee) {
        await logActivity(org.id, "payment", `Membership fee received from ${member!.name} (${inr(v.amount)})`, by);
        thankForFee(org, saved.fee, settle!.planName);
      } else await logActivity(org.id, logKind(type), existing ? `${word(type)} ${v.refNo} updated: ${cat.name} ${inr(v.amount)} (${data.party})` : `${word(type)} recorded: ${cat.name} ${inr(v.amount)} (${data.party})`, by);
    }

    const file = fd.get("attachment");
    if (isFile(file)) {
      const fileId = await saveUpload(file, { orgId: org.id, module: "finance", kind: "doc", by });
      await db.transaction.update({ where: { id: txnId }, data: { attachmentFileId: fileId } });
      await deleteUpload(existing?.attachmentFileId);
    }
  } catch (e) {
    if (e instanceof FeeTaken) return { error: "This member’s fee was recorded by someone else just now. Reload the page to see its latest status." };
    if (isUniqueError(e)) {
      const label = type === "INCOME" ? "Receipt" : "Voucher";
      const refNo = String(fd.get("refNo") ?? "").trim();
      const off = await db.transaction.findFirst({ where: { orgId: org.id, type, refNo, deactivatedAt: { not: null } }, select: { id: true } });
      return off
        ? { error: `${label} number ${refNo} belongs to a deactivated entry. Use another number, or reactivate that entry from “Show deactivated”.`, fieldErrors: { refNo: "Used by a deactivated entry" } }
        : { error: `${label} number already exists.`, fieldErrors: { refNo: "Already used" } };
    }
    return { error: errMsg(e) };
  }
  refresh(slug);
  await flash(id ? "Entry updated." : `${word(type)} added.`);
  redirect(`/o/${slug}/admin/finance/${type === "INCOME" ? "income" : "expense"}`);
}

/** An entry can also be a fee, contribution or registration, shown in Members, Events and the member app. */
function refresh(slug: string) {
  revalidatePath(`/o/${slug}/admin`, "layout");
  revalidatePath(`/o/${slug}/app`, "layout");
}

/** A category deactivated in Settings stays valid on the entry that already has it. */
function findCategory(orgId: number, type: T, id: number, current?: number | null) {
  return db.financeCategory.findFirst({ where: { id, orgId, type, ...(id === current ? INCLUDE_DEACTIVATED : {}) } });
}

/** No sub category is fine; otherwise it must belong to the category (a deactivated one only if the entry already has it). */
async function checkSub(subId: number | undefined, categoryId: number, current?: number | null) {
  if (!subId) return true;
  return !!(await db.financeSubCategory.findFirst({ where: { id: subId, categoryId, ...(subId === current ? INCLUDE_DEACTIVATED : {}) }, select: { id: true } }));
}

/**
 * Deactivates an entry: it stays in the database (with its attachment) but leaves the totals and reports.
 * The fee or registration it came from goes back to Not Paid; a contribution is deactivated with it.
 */
export async function deleteTransaction(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "finance:delete");
  const t = await db.transaction.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id } });
  if (!t) return gone(slug, "entry");
  const released = t.source === "MANUAL" ? false : await releaseSource(org, t, user.name);
  await db.transaction.updateMany({ where: { id: t.id, deactivatedAt: null }, data: { deactivatedAt: new Date() } });
  await logActivity(org.id, logKind(t.type), `${word(t.type)} ${t.refNo} deactivated: ${inr(t.amount)} (${t.party})`, user.name);
  refresh(slug);
  await flash(released ? `Entry ${t.refNo} deactivated. The payment shows as Not Paid again.` : `Entry ${t.refNo} deactivated. You can reactivate it from “Show deactivated”.`);
}
