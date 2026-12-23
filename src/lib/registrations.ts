import "server-only";
import { db } from "@/lib/db";
import { inr } from "@/lib/format";
import { logActivity, removeTransaction } from "@/lib/org";
import { deleteUpload } from "@/lib/storage";

/**
 * Registers a member, reusing their deactivated registration for this event if there is one
 * (one row per member and event): it starts again as a fresh, unpaid registration.
 */
export async function registerAgain(orgId: number, eventId: number, memberId: number, free: boolean) {
  const fresh = { paymentStatus: free ? ("PAID" as const) : ("UNPAID" as const), mode: null, referenceNo: null, paidAt: null, verifiedBy: null, transactionId: null, proofFileId: null, registeredAt: new Date(), deactivatedAt: null };
  return db.eventRegistration.upsert({
    where: { eventId_memberId: { eventId, memberId } },
    update: fresh,
    create: { orgId, eventId, memberId, paymentStatus: fresh.paymentStatus },
  });
}

/** Marks a paid registration as not paid again; its income entry leaves the ledger. */
export async function unpayRegistration(orgId: number, id: number, by: string) {
  const r = await db.eventRegistration.findFirst({ where: { id, orgId, paymentStatus: "PAID" }, include: { event: { select: { name: true, amount: true } }, member: { select: { name: true } } } });
  if (!r || !r.transactionId) return false;
  await removeTransaction(orgId, r.transactionId);
  await db.eventRegistration.update({ where: { id: r.id }, data: { paymentStatus: "UNPAID", mode: null, referenceNo: null, paidAt: null, verifiedBy: null, transactionId: null, proofFileId: null } });
  await logActivity(orgId, "payment", `Event payment undone: ${r.member.name} – ${r.event.name} (${inr(r.event.amount)})`, by);
  await deleteUpload(r.proofFileId);
  return true;
}
