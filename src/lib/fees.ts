// Membership fee payments, shared by the member form, the Members list and the member's page.
import "server-only";
import { db } from "@/lib/db";
import { dateInput, inr, todayUTC } from "@/lib/format";
import { logActivity, postAutoIncome, removeTransaction } from "@/lib/org";
import { modeAccount } from "@/lib/pay-modes";
import { queuePush } from "@/lib/push";

export type FeePayment = { paidOn: Date; mode: string; reference?: string | null };
type Org = { id: number; slug: string };

const about = (plan: string, reference?: string | null) => `${plan}${reference ? ` · Ref ${reference}` : ""}`;

/** The membership fee of the year we are in (Settings › Membership Fee), or null when it is not set. */
export async function feePlanForToday(orgId: number) {
  const today = todayUTC();
  return db.feePlan.findFirst({ where: { orgId, periodStart: { lte: today }, periodEnd: { gte: today } }, orderBy: { periodStart: "desc" } });
}

/** What the member form showed for a fee; sent back with the form so a change made elsewhere meanwhile is noticed. */
export function feeState(fee: { status: string; paidOn: Date | null; mode: string | null; reference: string | null } | null | undefined) {
  return fee ? [fee.status, dateInput(fee.paidOn), fee.mode ?? "", fee.reference ?? ""].join("|") : "none";
}

/** Marks a fee as paid and adds its income entry. False when it is already paid or no longer there. */
export async function payFee(org: Org, feeId: number, pay: FeePayment, by: string) {
  const fee = await db.memberFee.findFirst({ where: { id: feeId, orgId: org.id }, include: { member: true, feePlan: true } });
  if (!fee) return false;
  // claim it first, so two people recording the same payment cannot add the income twice
  const claimed = await db.memberFee.updateMany({ where: { id: fee.id, status: "UNPAID" }, data: { status: "PAID", paidOn: pay.paidOn, mode: pay.mode, reference: pay.reference ?? null } });
  if (!claimed.count) return false;
  try {
    const transactionId = await postAutoIncome({
      orgId: org.id,
      date: pay.paidOn,
      categoryName: "Membership Fee",
      party: `${fee.member.name} (${fee.member.membershipCode})`,
      memberId: fee.memberId,
      amount: Number(fee.amount),
      mode: pay.mode,
      description: about(fee.feePlan.name, pay.reference),
      source: "MEMBERSHIP_FEE",
      sourceId: fee.id,
      by,
    });
    await db.memberFee.update({ where: { id: fee.id }, data: { transactionId } });
  } catch (e) {
    await db.memberFee.update({ where: { id: fee.id }, data: { status: "UNPAID", paidOn: null, mode: null, reference: null } });
    throw e;
  }
  await logActivity(org.id, "payment", `Membership fee received from ${fee.member.name} (${inr(fee.amount)})`, by);
  thankForFee(org, fee, fee.feePlan.name);
  return true;
}

/** The "fee received" alert on the member's phone. */
export function thankForFee(org: Org, fee: { id: number; memberId: number; amount: unknown }, plan: string) {
  queuePush(org.id, [fee.memberId], { title: "Membership fee received", body: `Thank you! ${inr(Number(fee.amount))} received for ${plan}.`, url: `/o/${org.slug}/app/payments`, tag: `fee-${fee.id}` });
}

/** Corrects the date, mode or reference of a recorded payment, in the fee and in its income entry. */
export async function correctFee(org: Org, feeId: number, pay: FeePayment, by: string) {
  const fee = await db.memberFee.findFirst({ where: { id: feeId, orgId: org.id, status: "PAID" }, include: { member: { select: { name: true } }, feePlan: true } });
  if (!fee) return false;
  await db.memberFee.update({ where: { id: fee.id }, data: { paidOn: pay.paidOn, mode: pay.mode, reference: pay.reference ?? null } });
  const entry = fee.transactionId ? await db.transaction.findFirst({ where: { id: fee.transactionId, orgId: org.id }, select: { id: true, description: true } }) : null;
  if (entry) {
    // a description someone typed on the income entry is theirs: only our own text follows the reference
    const ours = !entry.description || entry.description === about(fee.feePlan.name, fee.reference);
    await db.transaction.update({ where: { id: entry.id }, data: { date: pay.paidOn, mode: pay.mode, account: await modeAccount(org.id, pay.mode), ...(ours ? { description: about(fee.feePlan.name, pay.reference) } : {}) } });
  }
  await logActivity(org.id, "payment", `Membership fee payment corrected: ${fee.member.name} (${inr(fee.amount)})`, by);
  return true;
}

/** Marks a paid fee as not paid again; its income entry leaves the ledger. */
export async function unpayFee(org: Org, feeId: number, by: string) {
  const fee = await db.memberFee.findFirst({ where: { id: feeId, orgId: org.id, status: "PAID" }, include: { member: { select: { name: true } } } });
  if (!fee) return false;
  await removeTransaction(org.id, fee.transactionId);
  await db.memberFee.update({ where: { id: fee.id }, data: { status: "UNPAID", paidOn: null, mode: null, reference: null, transactionId: null } });
  await logActivity(org.id, "payment", `Membership fee payment undone: ${fee.member.name} (${inr(fee.amount)})`, by);
  return true;
}

/** Marks a paid contribution as not paid again; its income entry leaves the ledger. */
export async function unpayContribution(org: Org, id: number, by: string) {
  const c = await db.contribution.findFirst({ where: { id, orgId: org.id, status: "PAID" }, include: { member: { select: { name: true } } } });
  if (!c) return false;
  await removeTransaction(org.id, c.transactionId);
  await db.contribution.update({ where: { id: c.id }, data: { status: "UNPAID", mode: null, reference: null, transactionId: null } });
  await logActivity(org.id, "payment", `Contribution "${c.title}" from ${c.member.name} marked as not paid (${inr(c.amount)})`, by);
  return true;
}
