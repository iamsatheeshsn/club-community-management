"use server";

import { gone } from "@/lib/gone";
import { flash } from "@/lib/flash";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, zDate, zOpt, zReq, type ActionResult } from "@/lib/action";
import { fmtDate, inr, parseDateInput } from "@/lib/format";
import { logActivity, postAutoIncome, removeTransaction } from "@/lib/org";
import { queuePush } from "@/lib/push";

const MODES = ["CASH", "UPI", "GPAY", "BANK", "CHEQUE"] as const;
const money = z.coerce.number({ error: "Enter an amount" }).positive("Amount must be greater than zero").max(99999999);
const path = (slug: string) => `/o/${slug}/admin`;

function refresh(slug: string) {
  revalidatePath(path(slug), "layout");
}

/* ---------------- Fee plans ---------------- */

const planSchema = z.object({ name: zReq("Plan name", 120), periodStart: zDate("Period start"), periodEnd: zDate("Period end"), amount: money });

export async function saveFeePlan(slug: string, id: number | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, id ? "fees:edit" : "fees:create");
  const p = planSchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const start = parseDateInput(p.data.periodStart)!;
  const end = parseDateInput(p.data.periodEnd)!;
  if (end < start) return { error: "Period end must be after period start.", fieldErrors: { periodEnd: "Before start" } };
  const data = { name: p.data.name, periodStart: start, periodEnd: end, amount: p.data.amount };
  try {
    if (id) {
      const plan = await db.feePlan.findFirst({ where: { id, orgId: org.id } });
      if (!plan) return { error: "Plan not found." };
      await db.feePlan.update({ where: { id }, data });
      // keep the amount of unpaid dues in sync with the plan
      await db.memberFee.updateMany({ where: { feePlanId: id, orgId: org.id, status: "UNPAID" }, data: { amount: p.data.amount } });
    } else {
      await db.feePlan.create({ data: { ...data, orgId: org.id } });
    }
    await logActivity(org.id, "fees", `Fee plan ${id ? "updated" : "created"}: ${data.name} (${inr(data.amount)})`, user.name);
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(slug);
  return { ok: true, message: "Fee plan saved." };
}

export async function assignFeePlan(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "fees:create");
  const plan = await db.feePlan.findFirst({ where: { id: Number(fd.get("planId")), orgId: org.id } });
  if (!plan) return gone(slug, "fee plan");
  const members = await db.member.findMany({ where: { orgId: org.id, status: "ACTIVE", fees: { none: { feePlanId: plan.id } } }, select: { id: true } });
  if (members.length) {
    await db.memberFee.createMany({ data: members.map((m) => ({ orgId: org.id, memberId: m.id, feePlanId: plan.id, amount: plan.amount })) });
    await logActivity(org.id, "fees", `${plan.name} assigned to ${members.length} active member(s)`, user.name);
    queuePush(
      org.id,
      members.map((m) => m.id),
      { title: `Membership fee due: ${plan.name}`, body: `${inr(plan.amount)} for ${fmtDate(plan.periodStart)} – ${fmtDate(plan.periodEnd)}.`, url: `/o/${slug}/app/membership`, tag: `fee-plan-${plan.id}` },
    );
    await flash(`${plan.name} assigned to ${members.length} member${members.length === 1 ? "" : "s"}.`);
  } else await flash("Every active member already has this fee plan.", "info");
  refresh(slug);
}

/* ---------------- Member fee payments ---------------- */

const paySchema = z.object({ paidOn: zDate("Payment date"), mode: z.enum(MODES, { error: "Select a mode" }), reference: zOpt(100) });

export async function recordFeePayment(slug: string, feeId: number, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "fees:edit");
  const p = paySchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const fee = await db.memberFee.findFirst({ where: { id: feeId, orgId: org.id }, include: { member: true, feePlan: true } });
  if (!fee) return { error: "Fee record not found." };
  if (fee.status === "PAID") return { error: "This fee is already marked as paid." };
  try {
    const date = parseDateInput(p.data.paidOn)!;
    const txnId = await postAutoIncome({
      orgId: org.id,
      date,
      categoryName: "Membership Fee",
      party: `${fee.member.name} (${fee.member.membershipCode})`,
      amount: Number(fee.amount),
      mode: p.data.mode,
      description: `${fee.feePlan.name}${p.data.reference ? ` · Ref ${p.data.reference}` : ""}`,
      source: "MEMBERSHIP_FEE",
      sourceId: fee.id,
      by: user.name,
    });
    await db.memberFee.update({ where: { id: fee.id }, data: { status: "PAID", paidOn: date, mode: p.data.mode, reference: p.data.reference ?? null, transactionId: txnId } });
    await logActivity(org.id, "payment", `Membership fee received from ${fee.member.name} (${inr(fee.amount)})`, user.name);
    queuePush(org.id, [fee.memberId], { title: "Membership fee received", body: `Thank you! ${inr(fee.amount)} received for ${fee.feePlan.name}.`, url: `/o/${slug}/app/payments`, tag: `fee-${fee.id}` });
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(slug);
  return { ok: true, message: "Payment recorded." };
}

export async function undoFeePayment(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "fees:edit");
  const fee = await db.memberFee.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id }, include: { member: { select: { name: true } } } });
  if (!fee || fee.status !== "PAID") return gone(slug, "fee");
  await removeTransaction(org.id, fee.transactionId);
  await db.memberFee.update({ where: { id: fee.id }, data: { status: "UNPAID", paidOn: null, mode: null, reference: null, transactionId: null } });
  await logActivity(org.id, "payment", `Membership fee payment undone: ${fee.member.name} (${inr(fee.amount)})`, user.name);
  refresh(slug);
  await flash("Payment undone.");
}

export async function removeMemberFee(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "fees:delete");
  const fee = await db.memberFee.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id }, include: { member: { select: { name: true } } } });
  if (!fee || fee.status === "PAID") return gone(slug, "fee");
  await db.memberFee.update({ where: { id: fee.id }, data: { deactivatedAt: new Date() } });
  await logActivity(org.id, "fees", `Membership fee deactivated: ${fee.member.name} (${inr(fee.amount)})`, user.name);
  refresh(slug);
  await flash("Fee deactivated. You can reactivate it from “Show deactivated”.");
}

/* ---------------- Contributions ---------------- */

const contribSchema = z.object({
  memberId: z.coerce.number({ error: "Select a member" }).int().positive("Select a member"),
  title: zReq("Title", 160),
  purpose: zOpt(160),
  amount: money,
  date: zDate("Date"),
  status: z.enum(["UNPAID", "PAID"]),
  mode: z.enum(MODES).optional().or(z.literal("").transform(() => undefined)),
  reference: zOpt(100),
});

export async function saveContribution(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "fees:create");
  const p = contribSchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const v = p.data;
  if (v.status === "PAID" && !v.mode) return { error: "Select the payment mode.", fieldErrors: { mode: "Required when paid" } };
  const member = await db.member.findFirst({ where: { id: v.memberId, orgId: org.id } });
  if (!member) return { error: "Member not found.", fieldErrors: { memberId: "Invalid" } };
  try {
    const date = parseDateInput(v.date)!;
    const c = await db.contribution.create({
      data: { orgId: org.id, memberId: member.id, title: v.title, purpose: v.purpose ?? null, amount: v.amount, date, status: v.status, mode: v.mode ?? null, reference: v.reference ?? null },
    });
    if (v.status === "PAID") {
      const txnId = await postAutoIncome({
        orgId: org.id,
        date,
        categoryName: "Contribution",
        party: `${member.name} (${member.membershipCode})`,
        amount: v.amount,
        mode: v.mode!,
        description: `${v.title}${v.purpose ? ` – ${v.purpose}` : ""}`,
        source: "CONTRIBUTION",
        sourceId: c.id,
        by: user.name,
      });
      await db.contribution.update({ where: { id: c.id }, data: { transactionId: txnId } });
    }
    await logActivity(org.id, "payment", `Contribution "${v.title}" from ${member.name} (${inr(v.amount)})`, user.name);
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(slug);
  return { ok: true, message: "Contribution saved." };
}

export async function markContributionPaid(slug: string, id: number, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "fees:edit");
  const p = paySchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const c = await db.contribution.findFirst({ where: { id, orgId: org.id }, include: { member: true } });
  if (!c || c.status === "PAID") return { error: "Contribution not found or already paid." };
  try {
    const date = parseDateInput(p.data.paidOn)!;
    const txnId = await postAutoIncome({
      orgId: org.id,
      date,
      categoryName: "Contribution",
      party: `${c.member.name} (${c.member.membershipCode})`,
      amount: Number(c.amount),
      mode: p.data.mode,
      description: c.title,
      source: "CONTRIBUTION",
      sourceId: c.id,
      by: user.name,
    });
    await db.contribution.update({ where: { id: c.id }, data: { status: "PAID", date, mode: p.data.mode, reference: p.data.reference ?? null, transactionId: txnId } });
    await logActivity(org.id, "payment", `Contribution "${c.title}" from ${c.member.name} marked as paid (${inr(c.amount)})`, user.name);
    queuePush(org.id, [c.memberId], { title: "Contribution received", body: `Thank you! ${inr(c.amount)} received for ${c.title}.`, url: `/o/${slug}/app/payments`, tag: `contribution-${c.id}` });
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(slug);
  return { ok: true, message: "Marked as paid." };
}

export async function deleteContribution(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "fees:delete");
  const c = await db.contribution.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id }, include: { member: { select: { name: true } } } });
  if (!c) return gone(slug, "contribution");
  const at = new Date(); // the linked income entry is deactivated with it (same timestamp, restored together)
  await removeTransaction(org.id, c.transactionId, at);
  await db.contribution.update({ where: { id: c.id }, data: { deactivatedAt: at } });
  await logActivity(org.id, "payment", `Contribution "${c.title}" from ${c.member.name} deactivated (${inr(c.amount)})`, user.name);
  refresh(slug);
  revalidatePath(`/o/${slug}/admin/finance`, "layout");
  await flash("Contribution deactivated. You can reactivate it from “Show deactivated”.");
}
