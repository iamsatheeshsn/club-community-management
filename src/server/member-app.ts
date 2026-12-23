"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { onlineMode } from "@/lib/pay-modes";
import { requireMember } from "@/lib/auth/session";
import type { ActionResult } from "@/lib/action";
import { eventPhase } from "@/lib/domain";
import { todayUTC } from "@/lib/format";
import { stale } from "@/lib/gone";
import { logActivity } from "@/lib/org";
import { registerAgain } from "@/lib/registrations";
import { deleteUpload, isFile, saveUpload, UploadError } from "@/lib/storage";

export async function respondMeeting(slug: string, meetingId: number, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, member } = await requireMember(slug);
  const inv = await db.meetingInvitee.findFirst({ where: { meetingId, memberId: member.id, meeting: { orgId: org.id } }, include: { meeting: true } });
  if (!inv) return stale(slug, "This meeting is no longer available.");
  const m = inv.meeting;
  if (m.status !== "SCHEDULED") return stale(slug, "This meeting is no longer open for responses.");
  if (m.date < todayUTC()) return stale(slug, "This meeting has already taken place.");
  const response = String(fd.get("response"));
  const allowed = m.responseMode === "ACCEPT_REJECT_TENTATIVE" ? ["ACCEPTED", "REJECTED", "TENTATIVE"] : m.responseMode === "ACCEPT_REJECT" ? ["ACCEPTED", "REJECTED"] : [];
  if (!allowed.includes(response)) return { error: "Please choose a valid response." };
  const reason = String(fd.get("reason") ?? "").trim().slice(0, 255);
  if (response !== "ACCEPTED" && !reason) return { error: "Please give a short reason.", fieldErrors: { reason: "Required" } };
  await db.meetingInvitee.update({
    where: { id: inv.id },
    data: { response: response as "ACCEPTED", reason: response === "ACCEPTED" ? null : reason, respondedAt: new Date(), viewedAt: inv.viewedAt ?? new Date() },
  });
  revalidatePath(`/o/${slug}/app`, "layout");
  revalidatePath(`/o/${slug}/admin/meetings`, "layout");
  return { ok: true, message: "Your response has been recorded." };
}

export async function registerForEvent(slug: string, eventId: number): Promise<ActionResult> {
  const { org, member } = await requireMember(slug);
  if (member.status !== "ACTIVE") return { error: "Only active members can register for events." };
  const e = await db.event.findFirst({ where: { id: eventId, orgId: org.id } });
  if (!e) return stale(slug, "This event is no longer available.");
  if (eventPhase(e, todayUTC()) !== "OPEN") return stale(slug, "Registration is not open for this event.");
  const exists = await db.eventRegistration.findUnique({ where: { eventId_memberId: { eventId, memberId: member.id } } });
  if (exists) return { ok: true, message: "You are already registered." };
  await registerAgain(org.id, eventId, member.id, Number(e.amount) === 0); // reuses a deactivated registration, if any
  await logActivity(org.id, "event", `${member.name} registered for ${e.name}`, member.name, "member");
  revalidatePath(`/o/${slug}/app`, "layout");
  revalidatePath(`/o/${slug}/admin/events`, "layout");
  return { ok: true, message: Number(e.amount) === 0 ? "You are registered!" : "Registered! Complete the payment below." };
}

export async function submitEventPayment(slug: string, eventId: number, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, member } = await requireMember(slug);
  const reg = await db.eventRegistration.findFirst({ where: { eventId, memberId: member.id, orgId: org.id } });
  if (!reg) return stale(slug, "This event or your registration is no longer available, so nothing was sent.");
  if (reg.paymentStatus === "PAID") return { error: "Payment is already confirmed." };
  const ref = String(fd.get("reference") ?? "").trim();
  if (!/^[A-Za-z0-9-]{6,40}$/.test(ref)) return { error: "Enter the UPI transaction / reference number (6–40 letters or digits).", fieldErrors: { reference: "Invalid" } };
  const dup = await db.eventRegistration.findFirst({ where: { orgId: org.id, referenceNo: ref, NOT: { id: reg.id } } });
  if (dup) return { error: "This reference number has already been used.", fieldErrors: { reference: "Already used" } };
  // Payment screenshot is optional; when correcting a reference without a new one, the one on file is kept.
  const file = fd.get("proof");
  let proofFileId = reg.proofFileId;
  if (isFile(file)) {
    try {
      proofFileId = await saveUpload(file, { orgId: org.id, module: "payment-proof", kind: "proof", by: member.name });
    } catch (e) {
      if (e instanceof UploadError) return { error: e.message, fieldErrors: { proof: e.message } };
      throw e;
    }
  }
  await db.eventRegistration.update({ where: { id: reg.id }, data: { mode: await onlineMode(org.id), referenceNo: ref, proofFileId } });
  if (reg.proofFileId && reg.proofFileId !== proofFileId) await deleteUpload(reg.proofFileId);
  await logActivity(org.id, "payment", `${member.name} sent GPay reference ${ref} (payment screenshot to check)`, member.name, "member");
  revalidatePath(`/o/${slug}/app`, "layout");
  revalidatePath(`/o/${slug}/admin`, "layout");
  return { ok: true, message: "Reference sent. It stays Not Paid until the treasurer checks it and marks it Paid." };
}
