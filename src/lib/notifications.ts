import "server-only";
import { db } from "@/lib/db";
import { ACTIVE } from "@/lib/deactivate";
import { billingMonths, orgStatus, subscriptionMonthStatus } from "@/lib/domain";
import { addDays, fmtDate, monthStart, todayUTC } from "@/lib/format";
import { noticeWhere, pollWhere } from "@/lib/member-data";

/** One entry in a bell panel. `id` must stay stable while the underlying situation is unchanged. */
export type NotificationItem = {
  id: string;
  title: string;
  text: string;
  href: string;
  icon: "payment" | "fees" | "meeting" | "event" | "member" | "notice" | "alert" | "org" | "subscription" | "poll" | "forum";
  tone: "amber" | "rose" | "blue" | "green" | "violet" | "sky";
  when?: string;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Organization admin: things that need action or attention soon. */
export async function orgNotifications(org: { id: number; slug: string; endDate: Date; startDate: Date; isActive: boolean }): Promise<NotificationItem[]> {
  const base = `/o/${org.slug}/admin`;
  const today = todayUTC();
  const week = addDays(today, 7);
  const [verify, pendingFees, meetings, events, expiring, joined] = await Promise.all([
    db.eventRegistration.groupBy({ by: ["eventId"], where: { orgId: org.id, paymentStatus: "UNPAID", referenceNo: { not: null } }, _count: true }),
    db.memberFee.count({ where: { orgId: org.id, status: "UNPAID" } }),
    db.meeting.findMany({ where: { orgId: org.id, status: "SCHEDULED", date: { gte: today, lte: week } }, orderBy: { date: "asc" }, take: 3, include: { committee: true } }),
    db.event.findMany({ where: { orgId: org.id, fromDate: { gte: today, lte: week } }, orderBy: { fromDate: "asc" }, take: 3 }),
    db.member.count({ where: { orgId: org.id, status: "ACTIVE", validTill: { gte: today, lte: addDays(today, 30) } } }),
    db.member.findMany({ where: { orgId: org.id, joinedAt: { gte: addDays(today, -7) } }, orderBy: { joinedAt: "desc" }, take: 3, select: { id: true, name: true, joinedAt: true } }),
  ]);
  const evNames = verify.length ? await db.event.findMany({ where: { id: { in: verify.map((v) => v.eventId) } }, select: { id: true, name: true } }) : [];
  const out: NotificationItem[] = [];
  for (const v of verify) {
    const ev = evNames.find((e) => e.id === v.eventId);
    out.push({ id: `verify-${v.eventId}-${v._count}`, title: `${plural(v._count, "payment screenshot")} to check`, text: `Sent for ${ev?.name ?? "an event"}: mark them Paid once checked`, href: `${base}/events/${v.eventId}?status=PROOF`, icon: "payment", tone: "amber" });
  }
  if (pendingFees) out.push({ id: `fees-${pendingFees}`, title: `${plural(pendingFees, "membership fee")} not paid`, text: "Record payments as members pay their dues", href: `${base}/membership-fees?status=UNPAID`, icon: "fees", tone: "rose" });
  for (const m of meetings) out.push({ id: `meet-${m.id}`, title: m.title, text: `${m.committee?.name ?? "General Body"} meeting at ${m.venue}`, href: `${base}/meetings/${m.id}`, icon: "meeting", tone: "violet", when: fmtDate(m.date) });
  for (const e of events) out.push({ id: `event-${e.id}`, title: e.name, text: `Event starts ${e.venue ? `at ${e.venue}` : "soon"}`, href: `${base}/events/${e.id}`, icon: "event", tone: "green", when: fmtDate(e.fromDate) });
  if (expiring) out.push({ id: `expiring-${expiring}`, title: `${plural(expiring, "membership")} expiring`, text: "Valid-till date falls within the next 30 days", href: `${base}/members`, icon: "alert", tone: "amber" });
  for (const m of joined) out.push({ id: `joined-${m.id}`, title: "New member joined", text: m.name, href: `${base}/members/${m.id}`, icon: "member", tone: "sky", when: fmtDate(m.joinedAt) });
  const st = orgStatus(org, today);
  if (st === "EXPIRING") out.unshift({ id: `sub-${fmtDate(org.endDate)}`, title: "Subscription expiring soon", text: `Your plan ends on ${fmtDate(org.endDate)}. Contact the platform admin to renew.`, href: `${base}/settings`, icon: "subscription", tone: "rose" });
  return out;
}

/** Platform admin: billing and subscription health across organizations. */
export async function superNotifications(): Promise<NotificationItem[]> {
  const today = todayUTC();
  const month = monthStart(today);
  const orgs = await db.organization.findMany({ include: { subscriptionPayments: { where: ACTIVE, select: { month: true } } }, orderBy: { name: "asc" } });
  const out: NotificationItem[] = [];
  let pendingNow = 0;
  for (const o of orgs) {
    const paid = new Set(o.subscriptionPayments.map((p) => p.month.getTime()));
    const overdue = billingMonths(o.startDate, o.endDate).filter((m) => m < month && subscriptionMonthStatus(m, o, paid.has(m.getTime()), today) === "OVERDUE").length;
    if (overdue) out.push({ id: `overdue-${o.id}-${overdue}`, title: `${o.name}: ${plural(overdue, "month")} overdue`, text: "Subscription payments not recorded", href: `/admin/organizations/${o.id}`, icon: "payment", tone: "rose" });
    if (subscriptionMonthStatus(month, o, paid.has(month.getTime()), today) === "PENDING") pendingNow++;
    const st = orgStatus(o, today);
    if (st === "EXPIRING") out.push({ id: `exp-${o.id}-${o.endDate.getTime()}`, title: `${o.name} expires soon`, text: `Activation period ends ${fmtDate(o.endDate)}`, href: `/admin/organizations/${o.id}`, icon: "alert", tone: "amber", when: fmtDate(o.endDate) });
    if (st === "INACTIVE" && o.isActive && o.endDate < today && o.endDate >= addDays(today, -30)) out.push({ id: `ended-${o.id}-${o.endDate.getTime()}`, title: `${o.name} has expired`, text: "Members and admins can no longer sign in", href: `/admin/organizations/${o.id}`, icon: "org", tone: "rose", when: fmtDate(o.endDate) });
  }
  if (pendingNow) out.unshift({ id: `pending-${month.getTime()}-${pendingNow}`, title: `${plural(pendingNow, "subscription")} due this month`, text: "Mark payments as they are received", href: "/admin/subscriptions?status=PENDING", icon: "subscription", tone: "violet" });
  return out;
}

/** Member app: notices, invitations, open events and dues for this member. */
export async function memberNotifications(org: { id: number; slug: string }, member: { id: number; categoryId: number | null }): Promise<NotificationItem[]> {
  const base = `/o/${org.slug}/app`;
  const today = todayUTC();
  const [notices, invites, dueFees, dueRegs, polls, replies] = await Promise.all([
    db.notice.findMany({ where: { ...(await noticeWhere(org.id, member)), publishDate: { gte: addDays(today, -7), lte: today } }, orderBy: { publishDate: "desc" }, take: 5 }),
    db.meetingInvitee.findMany({
      where: { memberId: member.id, response: null, meeting: { orgId: org.id, status: "SCHEDULED", date: { gte: today }, responseMode: { not: "NONE" } } },
      include: { meeting: true },
      orderBy: { meeting: { date: "asc" } },
      take: 3,
    }),
    db.memberFee.findMany({ where: { memberId: member.id, status: "UNPAID" }, include: { feePlan: true }, take: 3 }),
    db.eventRegistration.findMany({ where: { memberId: member.id, paymentStatus: "UNPAID", event: { toDate: { gte: today } } }, include: { event: true }, take: 3 }),
    db.poll.findMany({ where: { ...(await pollWhere(org.id, member)), closedAt: null, endDate: { gte: today }, votes: { none: { memberId: member.id } } }, orderBy: { endDate: "asc" }, take: 3 }),
    db.forumReply.findMany({
      where: { thread: { orgId: org.id, memberId: member.id }, createdAt: { gte: addDays(today, -7) }, OR: [{ memberId: null }, { memberId: { not: member.id } }] },
      orderBy: { createdAt: "desc" },
      include: { thread: { select: { title: true } } },
      take: 3,
    }),
  ]);
  const out: NotificationItem[] = [];
  for (const p of polls) out.push({ id: `poll-${p.id}`, title: "Poll: cast your vote", text: p.question, href: `${base}/polls/${p.id}`, icon: "poll", tone: "violet", when: `Closes ${fmtDate(p.endDate)}` });
  for (const r of replies) out.push({ id: `reply-${r.id}`, title: `${r.authorName} replied`, text: r.thread.title, href: `${base}/forums/${r.threadId}`, icon: "forum", tone: "sky", when: fmtDate(r.createdAt) });
  for (const i of invites) out.push({ id: `inv-${i.id}`, title: "Meeting invitation", text: `${i.meeting.title}: please respond`, href: `${base}/meetings/${i.meetingId}`, icon: "meeting", tone: "violet", when: fmtDate(i.meeting.date) });
  for (const r of dueRegs) out.push({ id: `reg-${r.id}`, title: "Event payment due", text: r.event.name, href: `${base}/events/${r.eventId}`, icon: "payment", tone: "amber", when: fmtDate(r.event.fromDate) });
  for (const f of dueFees) out.push({ id: `fee-${f.id}`, title: "Membership fee pending", text: f.feePlan.name, href: `${base}/membership`, icon: "fees", tone: "rose" });
  for (const n of notices) out.push({ id: `notice-${n.id}`, title: n.title, text: n.priority === "HIGH" ? "High priority notice" : "New notice", href: `${base}/notices/${n.id}`, icon: "notice", tone: n.priority === "HIGH" ? "rose" : "blue", when: fmtDate(n.publishDate) });
  return out;
}
