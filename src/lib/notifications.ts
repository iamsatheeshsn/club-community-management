import "server-only";
import { db } from "@/lib/db";
import { ACTIVE } from "@/lib/deactivate";
import { billingMonths, orgStatus, subscriptionMonthStatus } from "@/lib/domain";
import { addDays, fmtDate, monthStart, todayUTC } from "@/lib/format";
import { contentVersion } from "@/lib/content-version";
import { forumWhere, noticeWhere, pollWhere } from "@/lib/member-data";
import { NEW_MODULES, newByModule, type NewCounts, type Viewer } from "@/lib/new-content";
import type { Capability, Feature } from "@/lib/permissions";

/** One entry in a bell panel. `id` must stay stable while the underlying situation is unchanged. */
export type NotificationItem = {
  id: string;
  title: string;
  text: string;
  href: string;
  icon: "payment" | "fees" | "meeting" | "event" | "member" | "notice" | "alert" | "org" | "subscription" | "poll" | "forum";
  tone: "amber" | "rose" | "blue" | "green" | "violet" | "sky";
  when?: string;
  /** Member app only: already read by this member (kept in the database). The admin bells keep this in the browser. */
  read?: boolean;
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
  if (pendingFees) out.push({ id: `fees-${pendingFees}`, title: `${plural(pendingFees, "membership fee")} not paid`, text: "Record payments as members pay their dues", href: `${base}/members?fee=UNPAID`, icon: "fees", tone: "rose" });
  for (const m of meetings) out.push({ id: `meet-${m.id}`, title: m.title, text: `${m.committee?.name ?? "General Body"} meeting at ${m.venue}`, href: `${base}/meetings/${m.id}`, icon: "meeting", tone: "violet", when: fmtDate(m.date) });
  for (const e of events) out.push({ id: `event-${e.id}`, title: e.name, text: `Event starts ${e.venue ? `at ${e.venue}` : "soon"}`, href: `${base}/events/${e.id}`, icon: "event", tone: "green", when: fmtDate(e.fromDate) });
  if (expiring) out.push({ id: `expiring-${expiring}`, title: `${plural(expiring, "membership")} expiring`, text: "Valid-till date falls within the next 30 days", href: `${base}/members`, icon: "alert", tone: "amber" });
  for (const m of joined) out.push({ id: `joined-${m.id}`, title: "New member joined", text: m.name, href: `${base}/members/${m.id}`, icon: "member", tone: "sky", when: fmtDate(m.joinedAt) });
  const st = orgStatus(org, today);
  if (st === "EXPIRING") out.unshift({ id: `sub-${fmtDate(org.endDate)}`, title: "Subscription expiring soon", text: `Your plan ends on ${fmtDate(org.endDate)}. Contact the platform admin to renew.`, href: `${base}/settings`, icon: "subscription", tone: "rose" });
  return out;
}

/** The bell of one admin user: alerts only for the modules they can open. */
export async function orgUserNotifications(org: Parameters<typeof orgNotifications>[0], can: (c: Capability) => boolean) {
  const AREA: Record<string, Feature> = { members: "members", events: "registrations", meetings: "meetings", notices: "notices", finance: "finance" };
  return (await orgNotifications(org)).filter((n) => {
    if (n.icon === "fees") return can("fees:view"); // fees are part of the Members page but keep their own permission
    const area = n.href.split(`/o/${org.slug}/admin/`)[1]?.split(/[/?]/)[0];
    return !area || !AREA[area] || can(`${AREA[area]}:view`);
  });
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

/** Member app: notices, invitations, open events and dues for this member. `unread` = ids of notices not opened yet. */
async function memberNotifications(org: { id: number; slug: string }, member: Viewer, unread: { notices: number[] }): Promise<NotificationItem[]> {
  const base = `/o/${org.slug}/app`;
  const today = todayUTC();
  const [notices, invites, dueFees, dueRegs, polls, replies] = await Promise.all([
    db.notice.findMany({ where: { ...(await noticeWhere(org.id, member)), publishDate: { gte: addDays(today, -7), lte: today } }, orderBy: { publishDate: "desc" }, take: 20 }),
    db.meetingInvitee.findMany({
      where: { memberId: member.id, response: null, meeting: { orgId: org.id, status: "SCHEDULED", date: { gte: today }, responseMode: { not: "NONE" } } },
      include: { meeting: true },
      orderBy: { meeting: { date: "asc" } },
      take: 20,
    }),
    db.memberFee.findMany({ where: { memberId: member.id, status: "UNPAID" }, include: { feePlan: true }, take: 20 }),
    db.eventRegistration.findMany({ where: { memberId: member.id, paymentStatus: "UNPAID", event: { toDate: { gte: today } } }, include: { event: true }, take: 20 }),
    db.poll.findMany({ where: { ...(await pollWhere(org.id, member)), closedAt: null, endDate: { gte: today }, votes: { none: { memberId: member.id } } }, orderBy: { endDate: "asc" }, take: 20 }),
    db.forumReply.findMany({
      where: { thread: { ...(await forumWhere(org.id, member.id)), memberId: member.id }, createdAt: { gte: addDays(today, -7) }, OR: [{ memberId: null }, { memberId: { not: member.id } }] },
      orderBy: { createdAt: "desc" },
      include: { thread: { select: { title: true } } },
      take: 20,
    }),
  ]);
  // Read = opened from the bell (bell-* rows), or the item itself was opened anywhere else in the app.
  const refs = [...notices, ...invites, ...dueFees, ...dueRegs, ...polls, ...replies].map((x) => x.id);
  const seen = await db.contentView.findMany({
    where: { memberId: member.id, OR: [{ kind: { startsWith: "bell-" }, refId: { in: refs } }, { kind: "forum", refId: { in: replies.map((r) => r.threadId) } }] },
    select: { kind: true, refId: true, viewedAt: true },
  });
  const seenAt = new Map(seen.map((v) => [`${v.kind}-${v.refId}`, v.viewedAt]));
  const inBell = (key: string, since?: Date | null) => {
    const at = seenAt.get(`bell-${key}`);
    return !!at && (!since || at >= since);
  };
  const out: NotificationItem[] = [];
  const add = (key: string, read: boolean, item: Omit<NotificationItem, "id" | "read">) => out.push({ id: key, read: read || inBell(key), ...item });
  for (const p of polls) add(`poll-${p.id}`, false, { title: "Poll: cast your vote", text: p.question, href: `${base}/polls/${p.id}`, icon: "poll", tone: "violet", when: `Closes ${fmtDate(p.endDate)}` });
  for (const r of replies) {
    const opened = seenAt.get(`forum-${r.threadId}`);
    add(`reply-${r.id}`, r.createdAt < member.newContentSince || (!!opened && opened >= r.createdAt), { title: `${r.authorName} replied`, text: r.thread.title, href: `${base}/forums/${r.threadId}`, icon: "forum", tone: "sky", when: fmtDate(r.createdAt) });
  }
  for (const i of invites) add(`inv-${i.id}`, !!i.viewedAt, { title: "Meeting invitation", text: `${i.meeting.title}: please respond`, href: `${base}/meetings/${i.meetingId}`, icon: "meeting", tone: "violet", when: fmtDate(i.meeting.date) });
  for (const r of dueRegs) add(`reg-${r.id}`, false, { title: "Event payment due", text: r.event.name, href: `${base}/events/${r.eventId}`, icon: "payment", tone: "amber", when: fmtDate(r.event.fromDate) });
  for (const f of dueFees) add(`fee-${f.id}`, false, { title: "Membership fee pending", text: f.feePlan.name, href: `${base}/membership`, icon: "fees", tone: "rose" });
  for (const n of notices) {
    const key = `notice-${n.id}`;
    // published again after it was read in the bell: unread again, as on the Notices card
    const read = !unread.notices.includes(n.id) || inBell(key, n.publishedAt);
    out.push({ id: key, read, title: n.title, text: n.priority === "HIGH" ? "High priority notice" : "New notice", href: `${base}/notices/${n.id}`, icon: "notice", tone: n.priority === "HIGH" ? "rose" : "blue", when: fmtDate(n.publishDate) });
  }
  return out;
}

export type MemberLive = { counts: NewCounts; notifications: NotificationItem[]; version: string };

/** What the member app keeps current while it is open: unread counts per module, the bell, and the content version. */
export async function memberLive(org: { id: number; slug: string }, member: Viewer): Promise<MemberLive> {
  const [unread, version] = await Promise.all([newByModule(member), contentVersion(org.id, member)]);
  const counts = Object.fromEntries(NEW_MODULES.map((k) => [k, unread[k].length])) as NewCounts;
  return { counts, notifications: await memberNotifications(org, member, unread), version };
}

/** Marks bell entries as read. Only entries the member really has are stored. */
export async function readMemberNotifications(org: { id: number; slug: string }, member: Viewer, ids: string[]) {
  const mine = (await memberLive(org, member)).notifications.filter((n) => !n.read && ids.includes(n.id));
  const viewedAt = new Date();
  for (const n of mine) {
    const [, kind, ref] = n.id.match(/^([a-z]+)-(\d+)$/)!;
    const key = { memberId: member.id, kind: `bell-${kind}`, refId: Number(ref) };
    await db.contentView.upsert({ where: { memberId_kind_refId: key }, create: { ...key, viewedAt }, update: { viewedAt } }).catch(() => null); // read on two devices at once
  }
}
