"use server";

import { gone } from "@/lib/gone";
import { flash } from "@/lib/flash";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, zDate, zOpt, zReq, type ActionResult } from "@/lib/action";
import { fmtDate, parseDateInput } from "@/lib/format";
import { logActivity } from "@/lib/org";
import { queuePush } from "@/lib/push";
import { isFile, saveUpload } from "@/lib/storage";

const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Invalid time")
  .optional()
  .or(z.literal("").transform(() => undefined));

const schema = z.object({
  committeeId: z.string().optional(),
  title: zReq("Meeting title", 200),
  date: zDate("Meeting date"),
  startTime: time,
  endTime: time,
  venue: zReq("Venue", 160),
  description: zOpt(4000),
  responseMode: z.enum(["ACCEPT_REJECT", "ACCEPT_REJECT_TENTATIVE", "NONE"]),
});

/** Invitees: committee members (with designation) or every active member for a General Body meeting. */
async function inviteeSet(orgId: number, committeeId: number | null) {
  if (committeeId) {
    const cm = await db.committeeMember.findMany({ where: { committeeId }, select: { memberId: true, designation: true } });
    return new Map(cm.map((c) => [c.memberId, c.designation as string | null]));
  }
  const all = await db.member.findMany({ where: { orgId, status: "ACTIVE" }, select: { id: true } });
  return new Map(all.map((m) => [m.id, null as string | null]));
}

async function saveFiles(fd: FormData, orgId: number, meetingId: number, by: string) {
  for (const f of fd.getAll("attachments")) {
    if (!isFile(f)) continue;
    const fileId = await saveUpload(f, { orgId, module: "meetings", kind: "notice", by });
    await db.meetingAttachment.create({ data: { meetingId, fileId } });
  }
}

export async function saveMeeting(slug: string, id: number | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, id ? "meetings:edit" : "meetings:create");
  const p = schema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const v = p.data;
  if (v.startTime && v.endTime && v.endTime <= v.startTime) return { error: "End time must be after start time.", fieldErrors: { endTime: "Before start" } };
  const committeeId = Number(v.committeeId) || null;
  if (committeeId && !(await db.committee.findFirst({ where: { id: committeeId, orgId: org.id } }))) return { error: "Invalid committee.", fieldErrors: { committeeId: "Invalid" } };
  const agendas = fd
    .getAll("agenda")
    .map((a) => String(a).trim().slice(0, 255))
    .filter(Boolean);
  if (agendas.length === 0) return { error: "Add at least one agenda item." };

  const data = {
    committeeId,
    title: v.title,
    date: parseDateInput(v.date)!,
    startTime: v.startTime ?? null,
    endTime: v.endTime ?? null,
    venue: v.venue,
    description: v.description ?? null,
    responseMode: v.responseMode,
  };
  let mid = id;
  try {
    if (id) {
      const m = await db.meeting.findFirst({ where: { id, orgId: org.id }, include: { agendas: { orderBy: { seq: "asc" } } } });
      if (!m) return { error: "Meeting not found." };
      await db.meeting.update({ where: { id }, data });
      await logActivity(org.id, "meeting", `Meeting updated: ${v.title}`, user.name);
      // agendas: update in place by position so existing resolutions survive simple edits
      for (let i = 0; i < agendas.length; i++) {
        const existing = m.agendas[i];
        if (existing) await db.agendaItem.update({ where: { id: existing.id }, data: { seq: i + 1, title: agendas[i] } });
        else await db.agendaItem.create({ data: { meetingId: id, seq: i + 1, title: agendas[i] } });
      }
      const extra = m.agendas.slice(agendas.length).map((a) => a.id);
      if (extra.length) await db.agendaItem.deleteMany({ where: { id: { in: extra } } });
      // invitees: keep existing responses for people still invited
      const want = await inviteeSet(org.id, committeeId);
      const have = await db.meetingInvitee.findMany({ where: { meetingId: id }, select: { id: true, memberId: true } });
      const drop = have.filter((h) => !want.has(h.memberId)).map((h) => h.id);
      if (drop.length) await db.meetingInvitee.deleteMany({ where: { id: { in: drop } } });
      const haveIds = new Set(have.map((h) => h.memberId));
      const add = [...want].filter(([memberId]) => !haveIds.has(memberId));
      if (add.length) await db.meetingInvitee.createMany({ data: add.map(([memberId, designation]) => ({ meetingId: id, memberId, designation })) });
      for (const [memberId, designation] of want) if (haveIds.has(memberId)) await db.meetingInvitee.updateMany({ where: { meetingId: id, memberId }, data: { designation } });
    } else {
      const m = await db.meeting.create({ data: { ...data, orgId: org.id, agendas: { create: agendas.map((title, i) => ({ seq: i + 1, title })) } } });
      mid = m.id;
      const want = await inviteeSet(org.id, committeeId);
      await db.meetingInvitee.createMany({ data: [...want].map(([memberId, designation]) => ({ meetingId: m.id, memberId, designation })) });
      await logActivity(org.id, "meeting", `Meeting scheduled: ${v.title} on ${fmtDate(data.date)}`, user.name);
      queuePush(org.id, [...want.keys()], {
        title: `Meeting invitation: ${v.title}`,
        body: `${fmtDate(data.date)}${data.startTime ? ` at ${data.startTime}` : ""} · ${v.venue}${v.responseMode !== "NONE" ? ". Tap to respond." : ""}`,
        url: `/o/${slug}/app/meetings/${m.id}`,
        tag: `meeting-${m.id}`,
      });
    }
    await saveFiles(fd, org.id, mid!, user.name);
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath(`/o/${slug}/admin/meetings`, "layout");
  await flash(id ? "Meeting updated." : "Meeting scheduled. Invitations sent.");
  redirect(`/o/${slug}/admin/meetings/${mid}`);
}

const minutesSchema = z.object({ status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]), discussionPoints: zOpt(20000) });

export async function saveMinutes(slug: string, id: number, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "meetings:edit");
  const p = minutesSchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const m = await db.meeting.findFirst({ where: { id, orgId: org.id }, include: { agendas: true, invitees: true } });
  if (!m) return { error: "Meeting not found." };
  try {
    for (const a of m.agendas) {
      const vis = String(fd.get(`visibility_${a.id}`) ?? a.visibility);
      await db.agendaItem.update({
        where: { id: a.id },
        data: {
          resolution: String(fd.get(`resolution_${a.id}`) ?? "").trim().slice(0, 10000) || null,
          visibility: ["COMMITTEE", "ALL_COMMITTEES", "ALL_MEMBERS"].includes(vis) ? (vis as "COMMITTEE") : a.visibility,
        },
      });
    }
    const present = new Set(fd.getAll("attended").map(Number));
    await db.meetingInvitee.updateMany({ where: { meetingId: id, memberId: { in: [...present] } }, data: { attended: true } });
    await db.meetingInvitee.updateMany({ where: { meetingId: id, memberId: { notIn: [...present] } }, data: { attended: false } });
    await db.meeting.update({ where: { id }, data: { status: p.data.status, discussionPoints: p.data.discussionPoints ?? null } });
    await saveFiles(fd, org.id, id, user.name);
    await logActivity(org.id, "meeting", fd.get("saved") === "attendance" ? `Attendance saved: ${m.title} (${present.size} of ${m.invitees.length} present)` : `Minutes ${p.data.status === "COMPLETED" && m.status !== "COMPLETED" ? "recorded" : "updated"}: ${m.title}`, user.name);
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath(`/o/${slug}/admin/meetings`, "layout");
  await flash(fd.get("saved") === "attendance" ? `Attendance saved: ${new Set(fd.getAll("attended")).size} of ${m.invitees.length} present.` : "Minutes saved.");
  redirect(`/o/${slug}/admin/meetings/${id}`);
}

export async function setMeetingStatus(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "meetings:edit");
  const status = String(fd.get("status"));
  if (!["SCHEDULED", "COMPLETED", "CANCELLED"].includes(status)) return;
  const m = await db.meeting.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id }, include: { invitees: { select: { memberId: true } } } });
  if (!m) return gone(slug, "meeting");
  await db.meeting.update({ where: { id: m.id }, data: { status: status as "COMPLETED" } });
  await logActivity(org.id, "meeting", `Meeting marked ${status.toLowerCase()}: ${m.title}`, user.name);
  if (status === "CANCELLED" && m.status !== "CANCELLED")
    queuePush(org.id, m.invitees.map((i) => i.memberId), { title: `Meeting cancelled: ${m.title}`, body: `The meeting on ${fmtDate(m.date)} at ${m.venue} has been cancelled.`, url: `/o/${slug}/app/meetings/${m.id}`, tag: `meeting-${m.id}` });
  revalidatePath(`/o/${slug}/admin/meetings`, "layout");
  await flash(`Meeting marked ${status.toLowerCase()}.`);
}

export async function deleteMeeting(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "meetings:delete");
  const m = await db.meeting.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id } });
  if (!m) return gone(slug, "meeting");
  await db.meeting.update({ where: { id: m.id }, data: { deactivatedAt: new Date() } }); // agendas, attendance and files stay
  await logActivity(org.id, "meeting", `Meeting deactivated: ${m.title}`, user.name);
  revalidatePath(`/o/${slug}/admin/meetings`, "layout");
  await flash("Meeting deactivated. You can reactivate it from “Show deactivated”.");
  redirect(`/o/${slug}/admin/meetings`);
}

export async function removeMeetingAttachment(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "meetings:edit");
  const a = await db.meetingAttachment.findFirst({ where: { id: Number(fd.get("id")), meeting: { orgId: org.id } }, include: { meeting: { select: { title: true } } } });
  if (!a) return gone(slug, "attachment");
  await db.meetingAttachment.update({ where: { id: a.id }, data: { deactivatedAt: new Date() } });
  await logActivity(org.id, "meeting", `Attachment deactivated in meeting: ${a.meeting.title}`, user.name);
  revalidatePath(`/o/${slug}/admin/meetings`, "layout");
  await flash("Attachment deactivated. You can reactivate it from “Show deactivated”.");
}
