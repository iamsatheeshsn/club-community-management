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
import { logActivity } from "@/lib/org";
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
