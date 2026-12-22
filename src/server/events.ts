"use server";

import { gone } from "@/lib/gone";
import { flash } from "@/lib/flash";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { INCLUDE_DEACTIVATED } from "@/lib/deactivate";
import { registerAgain } from "@/lib/registrations";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, zDate, zOpt, zOptDate, zReq, type ActionResult } from "@/lib/action";
import { fmtDate, inr, parseDateInput, todayUTC } from "@/lib/format";
import { logActivity, postAutoIncome, removeTransaction } from "@/lib/org";
import { activeMemberIds, queuePush } from "@/lib/push";
import { deleteUpload, isFile, saveUpload } from "@/lib/storage";

const MODES = ["CASH", "UPI", "GPAY", "BANK", "CHEQUE"] as const;

const schema = z.object({
  name: zReq("Event name", 160),
  code: zOpt(40),
  eventType: zOpt(80),
  venue: zOpt(160),
  fromDate: zDate("From date"),
  toDate: zDate("To date"),
  regStart: zOptDate,
  regEnd: zOptDate,
  amount: z.coerce.number({ error: "Enter an amount" }).min(0, "Cannot be negative").max(9999999),
  description: zOpt(10000),
});

function refresh(slug: string) {
  revalidatePath(`/o/${slug}/admin/events`, "layout");
  revalidatePath(`/o/${slug}/app`, "layout");
}

export async function saveEvent(slug: string, id: number | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, id ? "events:edit" : "events:create");
  const p = schema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const v = p.data;
  const from = parseDateInput(v.fromDate)!;
  const to = parseDateInput(v.toDate)!;
  const rs = parseDateInput(v.regStart);
  const re = parseDateInput(v.regEnd);
  if (to < from) return { error: "End date must be on or after the start date.", fieldErrors: { toDate: "Before start" } };
  if (rs && re && re < rs) return { error: "Registration end must be after registration start.", fieldErrors: { regEnd: "Before start" } };
  const data = {
    name: v.name,
    code: v.code ?? null,
    eventType: v.eventType ?? null,
    venue: v.venue ?? null,
    fromDate: from,
    toDate: to,
    regStart: rs,
    regEnd: re,
    amount: v.amount,
    regOpen: fd.get("regOpen") === "on",
    description: v.description ?? null,
  };
  let eid = id;
  try {
    if (id) {
      const e = await db.event.findFirst({ where: { id, orgId: org.id } });
      if (!e) return { error: "Event not found." };
      await db.event.update({ where: { id }, data });
      await logActivity(org.id, "event", `Event updated: ${v.name}`, user.name);
    } else {
      eid = (await db.event.create({ data: { ...data, orgId: org.id } })).id;
      await logActivity(org.id, "event", `Event created: ${v.name} (${fmtDate(from)})`, user.name);
      queuePush(org.id, () => activeMemberIds(org.id), {
        title: `New event: ${v.name}`,
        body: `${fmtDate(from)}${to > from ? ` – ${fmtDate(to)}` : ""}${data.venue ? ` · ${data.venue}` : ""} · ${Number(v.amount) ? inr(v.amount) : "Free"}${data.regOpen ? ". Registration is open." : ""}`,
        url: `/o/${slug}/app/events/${eid}`,
        tag: `event-${eid}`,
      });
    }
    const banner = fd.get("banner");
    if (isFile(banner)) {
      const old = (await db.event.findUnique({ where: { id: eid! } }))?.bannerFileId;
      const fileId = await saveUpload(banner, { orgId: org.id, module: "events", kind: "image", by: user.name });
      await db.event.update({ where: { id: eid! }, data: { bannerFileId: fileId } });
      await deleteUpload(old);
    }
    const att = fd.get("attachment");
    if (isFile(att)) {
      const old = (await db.event.findUnique({ where: { id: eid! } }))?.attachmentFileId;
      const fileId = await saveUpload(att, { orgId: org.id, module: "events", kind: "doc", by: user.name });
      await db.event.update({ where: { id: eid! }, data: { attachmentFileId: fileId } });
      await deleteUpload(old);
    }
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(slug);
  await flash(id ? "Event updated." : "Event created.");
  redirect(`/o/${slug}/admin/events/${eid}`);
}

export async function toggleEventRegistration(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "events:edit");
  const e = await db.event.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id } });
  if (!e) return gone(slug, "event");
  await db.event.update({ where: { id: e.id }, data: { regOpen: !e.regOpen } });
  await logActivity(org.id, "event", `Registration ${e.regOpen ? "closed" : "opened"}: ${e.name}`, user.name);
  refresh(slug);
  await flash(e.regOpen ? "Registration closed." : "Registration opened.");
}

export async function deleteEvent(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "events:delete");
  const e = await db.event.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id }, include: { registrations: { where: { deactivatedAt: null } } } });
  if (!e) return gone(slug, "event");
  // Nothing is deleted: the event, its registrations and files stay. Its registration income leaves the
  // accounts with it (same timestamp, so reactivating the event brings exactly those entries back).
  const at = new Date();
  for (const r of e.registrations) await removeTransaction(org.id, r.transactionId, at);
  await db.event.update({ where: { id: e.id }, data: { deactivatedAt: at } });
  await logActivity(org.id, "event", `Event deactivated: ${e.name}`, user.name);
  refresh(slug);
  revalidatePath(`/o/${slug}/admin/finance`, "layout");
  await flash(`Event “${e.name}” deactivated. You can reactivate it from “Show deactivated”.`);
  redirect(`/o/${slug}/admin/events`);
}

/* ---------------- Registrations (admin side) ---------------- */


async function postEventIncome(orgId: number, regId: number, mode: (typeof MODES)[number], ref: string | null, by: string, date: Date) {
  const r = await db.eventRegistration.findFirst({ where: { id: regId, orgId }, include: { event: true, member: true } });
  if (!r) throw new Error("Registration not found.");
  const txnId = await postAutoIncome({
    orgId,
    date,
    categoryName: "Event Collection",
    party: `${r.member.name} (${r.member.membershipCode})`,
    amount: Number(r.event.amount),
    mode,
    description: `${r.event.name} registration${ref ? ` · Ref ${ref}` : ""}`,
    source: "EVENT",
    sourceId: r.id,
    by,
  });
  await db.eventRegistration.update({ where: { id: r.id }, data: { paymentStatus: "PAID", mode, referenceNo: ref, paidAt: new Date(), verifiedBy: by, transactionId: txnId } });
  await logActivity(orgId, "payment", `Event payment received: ${r.member.name} – ${r.event.name} (${inr(r.event.amount)})`, by);
}

const regSchema = z.object({
  memberId: z.coerce.number({ error: "Select a member" }).int().positive("Select a member"),
  paid: z.string().optional(),
  mode: z.enum(MODES).optional().or(z.literal("").transform(() => undefined)),
  reference: zOpt(100),
});

export async function adminRegister(slug: string, eventId: number, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "registrations:create");
  const p = regSchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const e = await db.event.findFirst({ where: { id: eventId, orgId: org.id } });
  if (!e) return { error: "Event not found." };
  const member = await db.member.findFirst({ where: { id: p.data.memberId, orgId: org.id } });
  if (!member) return { error: "Member not found." };
  const prior = await db.eventRegistration.findUnique({ where: { eventId_memberId: { eventId, memberId: member.id }, ...INCLUDE_DEACTIVATED } });
  if (prior && !prior.deactivatedAt) return { error: `${member.name} is already registered.` };
  const free = Number(e.amount) === 0;
  if (!free && p.data.paid === "on" && !p.data.mode) return { error: "Select the payment mode.", fieldErrors: { mode: "Required" } };
  try {
    const r = await registerAgain(org.id, eventId, member.id, free);
    await logActivity(org.id, "event", `${member.name} registered for ${e.name}`, user.name);
    if (!free && p.data.paid === "on") await postEventIncome(org.id, r.id, p.data.mode!, p.data.reference ?? null, user.name, todayUTC());
  } catch (err) {
    return { error: errMsg(err) };
  }
  refresh(slug);
  return { ok: true, message: `${member.name} registered.` };
}

const paySchema = z.object({ mode: z.enum(MODES, { error: "Select a mode" }), reference: zOpt(100), paidOn: zDate("Payment date") });

export async function recordEventPayment(slug: string, regId: number, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "registrations:edit");
  const p = paySchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const r = await db.eventRegistration.findFirst({ where: { id: regId, orgId: org.id } });
  if (!r || r.paymentStatus === "PAID") return { error: "Registration not found or already paid." };
  try {
    await postEventIncome(org.id, r.id, p.data.mode, p.data.reference ?? null, user.name, parseDateInput(p.data.paidOn)!);
    await pushEventPaid(slug, org.id, r.memberId, r.eventId);
  } catch (e) {
    return { error: errMsg(e) };
  }
  refresh(slug);
  return { ok: true, message: "Payment recorded." };
}

async function pushEventPaid(slug: string, orgId: number, memberId: number, eventId: number) {
  const ev = await db.event.findFirst({ where: { id: eventId, orgId }, select: { name: true, amount: true } });
  if (!ev) return;
  queuePush(orgId, [memberId], {
    title: "Payment confirmed",
    body: `Your payment of ${inr(ev.amount)} for ${ev.name} has been received. See you there!`,
    url: `/o/${slug}/app/events/${eventId}`,
    tag: `event-pay-${eventId}`,
  });
}

export async function verifyEventPayment(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "registrations:edit");
  const r = await db.eventRegistration.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id, paymentStatus: "UNPAID", referenceNo: { not: null } } });
  if (!r) return gone(slug, "registration");
  await postEventIncome(org.id, r.id, r.mode ?? "GPAY", r.referenceNo, user.name, todayUTC());
  await pushEventPaid(slug, org.id, r.memberId, r.eventId);
  refresh(slug);
  revalidatePath(`/o/${slug}/admin`, "layout");
  await flash("Marked as paid and added to income.");
}

export async function rejectEventPayment(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "registrations:edit");
  const r = await db.eventRegistration.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id, paymentStatus: "UNPAID", referenceNo: { not: null } }, include: { event: { select: { name: true } }, member: { select: { name: true } } } });
  if (!r) return gone(slug, "registration");
  await db.eventRegistration.update({ where: { id: r.id }, data: { paymentStatus: "UNPAID", referenceNo: null, mode: null, proofFileId: null } });
  await logActivity(org.id, "payment", `Payment reference rejected: ${r.member.name} – ${r.event.name}`, user.name);
  await deleteUpload(r.proofFileId);
  queuePush(org.id, [r.memberId], {
    title: "Payment not verified",
    body: `We couldn't verify your payment reference for ${r.event.name}. Please check it and submit again.`,
    url: `/o/${slug}/app/events/${r.eventId}`,
    tag: `event-pay-${r.id}`,
  });
  refresh(slug);
  revalidatePath(`/o/${slug}/admin`, "layout");
  await flash("Payment reference rejected. The member has been notified.");
}

export async function undoEventPayment(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "registrations:edit");
  const r = await db.eventRegistration.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id, paymentStatus: "PAID" }, include: { event: { select: { name: true, amount: true } }, member: { select: { name: true } } } });
  if (!r || !r.transactionId) return gone(slug, "registration");
  await removeTransaction(org.id, r.transactionId);
  await db.eventRegistration.update({ where: { id: r.id }, data: { paymentStatus: "UNPAID", mode: null, referenceNo: null, paidAt: null, verifiedBy: null, transactionId: null, proofFileId: null } });
  await logActivity(org.id, "payment", `Event payment undone: ${r.member.name} – ${r.event.name} (${inr(r.event.amount)})`, user.name);
  await deleteUpload(r.proofFileId);
  refresh(slug);
  await flash("Payment undone.");
}

export async function removeRegistration(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "registrations:delete");
  const r = await db.eventRegistration.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id }, include: { event: { select: { name: true } }, member: { select: { name: true } } } });
  if (!r) return gone(slug, "registration");
  const at = new Date();
  await removeTransaction(org.id, r.transactionId, at);
  await db.eventRegistration.update({ where: { id: r.id }, data: { deactivatedAt: at } });
  await logActivity(org.id, "event", `Registration deactivated: ${r.member.name} – ${r.event.name}`, user.name);
  refresh(slug);
  revalidatePath(`/o/${slug}/admin/finance`, "layout");
  await flash("Registration deactivated. You can reactivate it from “Show deactivated”.");
}
