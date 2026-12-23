"use server";

import { gone } from "@/lib/gone";
import { flash } from "@/lib/flash";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, zDate, zOpt, zReq, type ActionResult } from "@/lib/action";
import { payFee, unpayFee } from "@/lib/fees";
import { fmtDate, inr, parseDateInput } from "@/lib/format";
import { logActivity, postAutoIncome, removeTransaction } from "@/lib/org";
import { isModeAllowed } from "@/lib/pay-modes";
import { queuePush } from "@/lib/push";

const noMode: ActionResult = { error: "Select the payment mode.", fieldErrors: { mode: "Select a mode" } };
const money = z.coerce.number({ error: "Enter an amount" }).positive("Amount must be greater than zero").max(99999999);
const path = (slug: string) => `/o/${slug}/admin`;

function refresh(slug: string) {
  revalidatePath(path(slug), "layout");
}

/* ---------------- Membership fee per year (Settings › Membership Fee) ---------------- */

const planSchema = z.object({ name: zReq("Name", 120), periodStart: zDate("Period start"), periodEnd: zDate("Period end"), amount: money });

export async function saveFeePlan(slug: string, id: number | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, id ? "fees:edit" : "fees:create");
  const p = planSchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const start = parseDateInput(p.data.periodStart)!;
  const end = parseDateInput(p.data.periodEnd)!;
  if (end < start) return { error: "Period end must be after period start.", fieldErrors: { periodEnd: "Before start" } };
  const data = { name: p.data.name, periodStart: start, periodEnd: end, amount: p.data.amount };
  try {
    const plan = id ? await db.feePlan.findFirst({ where: { id, orgId: org.id } }) : null;
    if (id && !plan) return { error: "Fee not found." };
    // one fee per period: the member form must know which amount applies
    if (!plan || plan.periodStart.getTime() !== start.getTime() || plan.periodEnd.getTime() !== end.getTime()) {
      const clash = await db.feePlan.findFirst({ where: { orgId: org.id, id: id ? { not: id } : undefined, periodStart: { lte: end }, periodEnd: { gte: start } } });
      if (clash) return { error: `${clash.name} already covers ${fmtDate(clash.periodStart)} – ${fmtDate(clash.periodEnd)}. Change its amount, or choose other dates.`, fieldErrors: { periodStart: "Overlaps another fee" } };
    }
    if (id) {
      await db.feePlan.update({ where: { id }, data });
      // keep the amount of unpaid dues in sync with the plan
      await db.memberFee.updateMany({ where: { feePlanId: id, orgId: org.id, status: "UNPAID" }, data: { amount: p.data.amount } });
    } else {
      await db.feePlan.create({ data: { ...data, orgId: org.id } });
    }
    await logActivity(org.id, "fees", `Membership fee ${id ? "changed" : "set"}: ${data.name} (${inr(data.amount)})`, user.name);
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(slug);
  return { ok: true, message: "Membership fee saved." };
}

export async function assignFeePlan(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "fees:create");
  const plan = await db.feePlan.findFirst({ where: { id: Number(fd.get("planId")), orgId: org.id } });
  if (!plan) return gone(slug, "fee");
  const members = await db.member.findMany({ where: { orgId: org.id, status: "ACTIVE", fees: { none: { feePlanId: plan.id } } }, select: { id: true } });
  if (members.length) {
    await db.memberFee.createMany({ data: members.map((m) => ({ orgId: org.id, memberId: m.id, feePlanId: plan.id, amount: plan.amount })) });
    await logActivity(org.id, "fees", `${plan.name} added to ${members.length} active member(s) as not paid`, user.name);
    queuePush(
      org.id,
      members.map((m) => m.id),
      { title: `Membership fee due: ${plan.name}`, body: `${inr(plan.amount)} for ${fmtDate(plan.periodStart)} – ${fmtDate(plan.periodEnd)}.`, url: `/o/${slug}/app/membership`, tag: `fee-plan-${plan.id}` },
    );
    await flash(`${plan.name} added to ${members.length} member${members.length === 1 ? "" : "s"} as not paid.`);
  } else await flash("Every active member already has this fee.", "info");
  refresh(slug);
}

/* ---------------- Member fee payments ---------------- */

const paySchema = z.object({ paidOn: zDate("Payment date"), mode: zReq("Mode", 20), reference: zOpt(100) });

export async function recordFeePayment(slug: string, feeId: number, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "fees:edit");
  const p = paySchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  if (!(await isModeAllowed(org.id, p.data.mode))) return noMode;
  try {
    const ok = await payFee(org, feeId, { paidOn: parseDateInput(p.data.paidOn)!, mode: p.data.mode, reference: p.data.reference }, user.name);
    if (!ok) return { error: "This fee is already paid or no longer there. Reload the page to see its latest status." };
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(slug);
  return { ok: true, message: "Payment recorded." };
}

export async function undoFeePayment(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "fees:edit");
  if (!(await unpayFee(org, Number(fd.get("id")), user.name))) return gone(slug, "fee");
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
  await flash("Fee deactivated. You can reactivate it from the member’s page.");
}

/* ---------------- Contributions ---------------- */

const contribSchema = z.object({
  memberId: z.coerce.number({ error: "Select a member" }).int().positive("Select a member"),
  title: zReq("Title", 160),
  purpose: zOpt(160),
  amount: money,
  date: zDate("Date"),
  status: z.enum(["UNPAID", "PAID"]),
  mode: zOpt(20),
  reference: zOpt(100),
});

export async function saveContribution(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "fees:create");
  const p = contribSchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const v = p.data;
  if (v.status === "PAID" && !v.mode) return { error: "Select the payment mode.", fieldErrors: { mode: "Required when paid" } };
  if (v.mode && !(await isModeAllowed(org.id, v.mode))) return noMode;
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
        memberId: member.id,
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
  if (!(await isModeAllowed(org.id, p.data.mode))) return noMode;
  const c = await db.contribution.findFirst({ where: { id, orgId: org.id }, include: { member: true } });
  if (!c || c.status === "PAID") return { error: "Contribution not found or already paid." };
  try {
    const date = parseDateInput(p.data.paidOn)!;
    const txnId = await postAutoIncome({
      orgId: org.id,
      date,
      categoryName: "Contribution",
      party: `${c.member.name} (${c.member.membershipCode})`,
      memberId: c.memberId,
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
