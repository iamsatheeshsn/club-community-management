// Income that was added by a membership fee, contribution or event payment is tied to that record.
// Changing the income changes the record with it, so nobody shows as Paid without money behind it.
import "server-only";
import { db } from "@/lib/db";
import { unpayContribution, unpayFee } from "@/lib/fees";
import { unpayRegistration } from "@/lib/registrations";
import type { TxnSource } from "@/generated/prisma/client";

type Entry = { id: number; orgId: number; source: TxnSource; sourceId: number | null };

/** The date and mode of an entry were corrected: the same correction on the payment it came from. */
export async function syncSource(t: Entry, before: { date: Date }, now: { date: Date; mode: string }) {
  if (!t.sourceId) return;
  const where = { id: t.sourceId, orgId: t.orgId, transactionId: t.id };
  if (t.source === "MEMBERSHIP_FEE") await db.memberFee.updateMany({ where, data: { paidOn: now.date, mode: now.mode } });
  if (t.source === "CONTRIBUTION") await db.contribution.updateMany({ where, data: { date: now.date, mode: now.mode } });
  // paidAt also holds the time of day: leave it alone unless the date itself was changed
  if (t.source === "EVENT") await db.eventRegistration.updateMany({ where, data: { mode: now.mode, ...(before.date.getTime() === now.date.getTime() ? {} : { paidAt: now.date }) } });
}

/** Takes the entry out of the accounts and marks the payment it came from as not paid. False when there is no such payment. */
export async function releaseSource(org: { id: number; slug: string }, t: Entry, by: string) {
  if (!t.sourceId) return false;
  const where = { id: t.sourceId, orgId: org.id, transactionId: t.id };
  if (t.source === "MEMBERSHIP_FEE") return !!(await db.memberFee.findFirst({ where, select: { id: true } })) && unpayFee(org, t.sourceId, by);
  if (t.source === "CONTRIBUTION") return !!(await db.contribution.findFirst({ where, select: { id: true } })) && unpayContribution(org, t.sourceId, by);
  if (t.source === "EVENT") return !!(await db.eventRegistration.findFirst({ where, select: { id: true } })) && unpayRegistration(org.id, t.sourceId, by);
  return false;
}
