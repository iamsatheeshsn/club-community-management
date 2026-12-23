"use server";

import { revalidatePath } from "next/cache";
import type { ActivityKind } from "@/lib/activity";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ONLY_DEACTIVATED } from "@/lib/deactivate";
import { flash } from "@/lib/flash";
import { fmtDate } from "@/lib/format";
import { logActivity } from "@/lib/org";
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
  financeSubCategory: "masterdata:delete",
  designation: "masterdata:delete",
  paymentMode: "masterdata:delete",
} as const satisfies Record<string, Capability>;

export type ReactivateKind = keyof typeof KINDS;

const on = { deactivatedAt: null };

const KIND_ACTIVITY: Record<ReactivateKind, ActivityKind> = {
  notice: "notice",
  noticeAttachment: "notice",
  event: "event",
  registration: "event",
  meeting: "meeting",
  meetingAttachment: "meeting",
  poll: "poll",
  thread: "forum",
  reply: "forum",
  committee: "committee",
  transaction: "finance",
  fee: "fees",
  contribution: "payment",
  bank: "finance",
  user: "settings",
  memberCategory: "settings",
  financeCategory: "settings",
  financeSubCategory: "settings",
  designation: "settings",
  paymentMode: "settings",
};

/** How the Activity Log names a record that was just reactivated. */
async function recordName(kind: ReactivateKind, id: number, orgId: number): Promise<string | undefined> {
  const where = { id, orgId };
  const member = { select: { name: true } };
  switch (kind) {
    case "notice":
      return (await db.notice.findFirst({ where }))?.title;
    case "noticeAttachment":
      return (await db.noticeAttachment.findFirst({ where: { id, notice: { orgId } }, include: { notice: true } }))?.notice.title;
    case "event":
      return (await db.event.findFirst({ where }))?.name;
    case "registration": {
      const r = await db.eventRegistration.findFirst({ where, include: { member, event: true } });
      return r ? `${r.member.name} – ${r.event.name}` : undefined;
    }
    case "meeting":
      return (await db.meeting.findFirst({ where }))?.title;
    case "meetingAttachment":
      return (await db.meetingAttachment.findFirst({ where: { id, meeting: { orgId } }, include: { meeting: true } }))?.meeting.title;
    case "poll":
      return (await db.poll.findFirst({ where }))?.question;
    case "thread":
      return (await db.forumThread.findFirst({ where }))?.title;
    case "reply":
      return (await db.forumReply.findFirst({ where: { id, thread: { orgId } }, include: { thread: true } }))?.thread.title;
    case "committee":
      return (await db.committee.findFirst({ where }))?.name;
    case "transaction":
      return (await db.transaction.findFirst({ where }))?.refNo;
    case "fee": {
      const f = await db.memberFee.findFirst({ where, include: { member, feePlan: true } });
      return f ? `${f.member.name} – ${f.feePlan.name}` : undefined;
    }
    case "contribution": {
      const c = await db.contribution.findFirst({ where, include: { member } });
      return c ? `${c.title} – ${c.member.name}` : undefined;
    }
    case "bank": {
      const b = await db.bankReconciliation.findFirst({ where });
      return b ? fmtDate(b.statementDate) : undefined;
    }
    case "user":
      return (await db.orgUser.findFirst({ where }))?.name;
    case "memberCategory":
      return (await db.memberCategory.findFirst({ where }))?.name;
    case "financeCategory":
      return (await db.financeCategory.findFirst({ where }))?.name;
    case "financeSubCategory":
      return (await db.financeSubCategory.findFirst({ where }))?.name;
    case "designation":
      return (await db.committeeDesignation.findFirst({ where }))?.name;
    case "paymentMode":
      return (await db.paymentMode.findFirst({ where }))?.name;
  }
}

/** Brings back a deactivated record (from a "Show deactivated" list). */
export async function reactivateRecord(slug: string, fd: FormData) {
  const kind = String(fd.get("kind")) as ReactivateKind;
  if (!(kind in KINDS)) return;
  const { org, user, isAdmin } = await requireOrgAdmin(slug, KINDS[kind]);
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
    case "financeSubCategory":
      label = "Sub category";
      await db.financeSubCategory.updateMany({ where: mine, data: on });
      break;
    case "designation":
      label = "Designation";
      await db.committeeDesignation.updateMany({ where: mine, data: on });
      break;
    case "paymentMode":
      label = "Payment mode";
      await db.paymentMode.updateMany({ where: mine, data: on });
      break;
  }

  const name = await recordName(kind, id, org.id);
  if (name) await logActivity(org.id, KIND_ACTIVITY[kind], `${label} reactivated: ${name}`, user.name);
  revalidatePath(`/o/${slug}/admin`, "layout");
  revalidatePath(`/o/${slug}/app`, "layout");
  await flash(`${label} reactivated.`);
}
