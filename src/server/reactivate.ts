"use server";

import { revalidatePath } from "next/cache";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ONLY_DEACTIVATED } from "@/lib/deactivate";
import { flash } from "@/lib/flash";
import { normalizePermissions, type Capability } from "@/lib/permissions";

/** What can be reactivated, and the permission needed (the same one that deactivates it). */
const KINDS = {
  notice: "notices:delete",
  noticeAttachment: "notices:edit",
  event: "events:delete",
  registration: "registrations:delete",
  meeting: "meetings:delete",
  meetingAttachment: "meetings:edit",
  poll: "polls:delete",
  thread: "forums:delete",
  reply: "forums:delete",
  committee: "committees:delete",
  transaction: "finance:delete",
  fee: "fees:delete",
  contribution: "fees:delete",
  bank: "bank:delete",
  user: "users:delete",
  memberCategory: "masterdata:delete",
  financeCategory: "masterdata:delete",
  designation: "masterdata:delete",
} as const satisfies Record<string, Capability>;

export type ReactivateKind = keyof typeof KINDS;

const on = { deactivatedAt: null };

/** Brings back a deactivated record (from a "Show deactivated" list). */
export async function reactivateRecord(slug: string, fd: FormData) {
  const kind = String(fd.get("kind")) as ReactivateKind;
  if (!(kind in KINDS)) return;
  const { org, isAdmin } = await requireOrgAdmin(slug, KINDS[kind]);
  const id = Number(fd.get("id")) || 0;
  const mine = { id, orgId: org.id, ...ONLY_DEACTIVATED };
  let label = "Record";

  switch (kind) {
    case "notice":
      label = "Notice";
      await db.notice.updateMany({ where: mine, data: on });
      break;
    case "noticeAttachment":
      label = "Attachment";
      await db.noticeAttachment.updateMany({ where: { id, notice: { orgId: org.id }, ...ONLY_DEACTIVATED }, data: on });
      break;
    case "event": {
      label = "Event";
      const e = await db.event.findFirst({ where: mine });
      if (!e) break;
      // the registration income that left the accounts with the event comes back with it
      const regs = await db.eventRegistration.findMany({ where: { eventId: e.id, deactivatedAt: null, transactionId: { not: null } }, select: { transactionId: true } });
      await db.transaction.updateMany({ where: { orgId: org.id, id: { in: regs.map((r) => r.transactionId!) }, deactivatedAt: e.deactivatedAt }, data: on });
      await db.event.update({ where: { id: e.id }, data: on });
      break;
    }
    case "registration": {
      label = "Registration";
      const r = await db.eventRegistration.findFirst({ where: mine });
      if (!r) break;
      if (r.transactionId) await db.transaction.updateMany({ where: { id: r.transactionId, orgId: org.id, deactivatedAt: r.deactivatedAt }, data: on });
      await db.eventRegistration.update({ where: { id: r.id }, data: on });
      break;
    }
    case "meeting":
      label = "Meeting";
      await db.meeting.updateMany({ where: mine, data: on });
      break;
    case "meetingAttachment":
      label = "Attachment";
      await db.meetingAttachment.updateMany({ where: { id, meeting: { orgId: org.id }, ...ONLY_DEACTIVATED }, data: on });
      break;
    case "poll":
      label = "Poll";
      await db.poll.updateMany({ where: mine, data: on });
      break;
    case "thread":
      label = "Discussion";
      await db.forumThread.updateMany({ where: mine, data: on });
      break;
    case "reply":
      label = "Reply";
      await db.forumReply.updateMany({ where: { id, thread: { orgId: org.id }, ...ONLY_DEACTIVATED }, data: on });
      break;
    case "committee":
      label = "Committee";
      await db.committee.updateMany({ where: mine, data: on });
      break;
    case "transaction":
      label = "Entry";
      await db.transaction.updateMany({ where: { ...mine, source: "MANUAL" }, data: on });
      break;
    case "fee": {
      label = "Fee";
      await db.memberFee.updateMany({ where: mine, data: on });
      break;
    }
    case "contribution": {
      label = "Contribution";
      const c = await db.contribution.findFirst({ where: mine });
      if (!c) break;
      if (c.transactionId) await db.transaction.updateMany({ where: { id: c.transactionId, orgId: org.id, deactivatedAt: c.deactivatedAt }, data: on });
      await db.contribution.update({ where: { id: c.id }, data: on });
      break;
    }
    case "bank":
      label = "Statement";
      await db.bankReconciliation.updateMany({ where: mine, data: on });
      break;
    case "user": {
      label = "Admin user";
      const u = await db.orgUser.findFirst({ where: mine });
      if (!u) break;
      // same rule as deactivating: only a full-access administrator may bring back another one
      if (normalizePermissions(u.permissions) === null && !isAdmin) return void (await flash("Only a full-access administrator can reactivate another full-access administrator.", "error"));
      await db.orgUser.update({ where: { id: u.id }, data: on });
      break;
    }
    case "memberCategory":
      label = "Category";
      await db.memberCategory.updateMany({ where: mine, data: on });
      break;
    case "financeCategory":
      label = "Category";
      await db.financeCategory.updateMany({ where: mine, data: on });
      break;
    case "designation":
      label = "Designation";
      await db.committeeDesignation.updateMany({ where: mine, data: on });
      break;
  }

  revalidatePath(`/o/${slug}/admin`, "layout");
  revalidatePath(`/o/${slug}/app`, "layout");
  await flash(`${label} reactivated.`);
}
