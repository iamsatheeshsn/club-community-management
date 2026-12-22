import "server-only";
import { db } from "@/lib/db";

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
