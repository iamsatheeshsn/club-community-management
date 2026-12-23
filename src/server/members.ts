"use server";

import { gone } from "@/lib/gone";
import { flash } from "@/lib/flash";
import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { isModeAllowed } from "@/lib/pay-modes";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, isUniqueError, zDate, zMobile, zOpt, zReq, type ActionResult } from "@/lib/action";
import { INCLUDE_DEACTIVATED } from "@/lib/deactivate";
import { correctFee, feeState, payFee, unpayFee, type FeePayment } from "@/lib/fees";
import { inr, parseDateInput } from "@/lib/format";
import { cleanNumber, personalFields, zMemberPassword } from "@/lib/member-fields";
import { temporaryPassword } from "@/lib/member-password";
import { logActivity } from "@/lib/org";
import { deleteUpload, isFile, saveUpload } from "@/lib/storage";

// Only the membership ID, name and mobile number are required; members can fill in the rest from the app.
const memberSchema = z.object({
  membershipCode: zReq("Membership ID", 40),
  name: zReq("Name", 120),
  mobile: zMobile(),
  ...personalFields,
  status: z.enum(["ACTIVE", "INACTIVE", "EXPIRED", "PENDING"]).default("ACTIVE"),
  validTill: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date").optional(),
  categoryId: z.coerce.number().int().optional(),
  notes: zOpt(4000),
  password: zMemberPassword.optional(),
});

// The fee part of the form. The amount is never read from the form: it comes from Settings › Membership Fee.
const feeSchema = z.discriminatedUnion("feeStatus", [
  z.object({ feeStatus: z.literal("UNPAID") }),
  z.object({
    feeStatus: z.literal("PAID"),
    feePaidOn: zDate("Payment date"),
    feeMode: zReq("Payment mode", 20),
    feeReference: zOpt(100),
  }),
]);

type FeeChange = { plan: { id: number; name: string; amount: unknown }; feeId: number | null; was: "PAID" | "UNPAID" | null; pay: FeePayment | null };

/** Reads the fee part of the form: what to change, null when nothing changes, or the error to show. */
async function readFee(orgId: number, memberId: number | null, form: Record<string, string | undefined>, mayRecord: boolean): Promise<FeeChange | null | { error: ActionResult }> {
  if (!form.feePlanId || !form.feeStatus) return null;
  const p = feeSchema.safeParse(form);
  if (!p.success) return { error: fieldErrors(p.error) };
  const plan = await db.feePlan.findFirst({ where: { id: Number(form.feePlanId) || 0, orgId } });
  if (!plan) return { error: { error: "The membership fee was changed in Settings. Open this form again to see it." } };
  const pay = p.data.feeStatus === "PAID" ? { paidOn: parseDateInput(p.data.feePaidOn)!, mode: p.data.feeMode, reference: p.data.feeReference ?? null } : null;
  const want = feeState({ status: p.data.feeStatus, paidOn: pay?.paidOn ?? null, mode: pay?.mode ?? null, reference: pay?.reference ?? null });
  if (memberId && want === form.feeWas) return null; // left as it was
  // a new member starts with an unpaid fee whoever adds them; anything else needs the fee permission
  if (!mayRecord && (memberId || pay)) return { error: { error: "You do not have permission to record fee payments.", fieldErrors: { feeStatus: "Not allowed" } } };
  const now = memberId ? await db.memberFee.findFirst({ where: { orgId, memberId, feePlanId: plan.id, ...INCLUDE_DEACTIVATED } }) : null;
  if (memberId && (feeState(now) !== form.feeWas || now?.deactivatedAt))
    return { error: { error: "This member's fee was changed while the form was open. Open Edit Member again to see the latest status.", fieldErrors: { feeStatus: "Changed meanwhile" } } };
  if (pay && !(await isModeAllowed(orgId, pay.mode, now?.mode))) return { error: { error: "Select the payment mode.", fieldErrors: { feeMode: "Select a mode" } } };
  return { plan: { ...plan, amount: now?.amount ?? plan.amount }, feeId: now?.id ?? null, was: now?.status ?? null, pay };
}

async function applyFee(org: { id: number; slug: string }, memberId: number, c: FeeChange, by: string) {
  const feeId = c.feeId ?? (await db.memberFee.create({ data: { orgId: org.id, memberId, feePlanId: c.plan.id, amount: Number(c.plan.amount) } })).id;
  if (!c.pay) return c.was === "PAID" ? unpayFee(org, feeId, by) : true;
  return c.was === "PAID" ? correctFee(org, feeId, c.pay, by) : payFee(org, feeId, c.pay, by);
}

export async function saveMember(slug: string, id: number | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user, can } = await requireOrgAdmin(slug, id ? "members:edit" : "members:create");
  const form = formObject(fd);
  const p = memberSchema.safeParse(form);
  const fee = await readFee(org.id, id, form, can("fees:edit"));
  const feeError = fee && "error" in fee ? fee.error : undefined;
  if (!p.success) {
    const e = fieldErrors(p.error)!;
    return { ...e, fieldErrors: { ...e.fieldErrors, ...feeError?.fieldErrors } }; // everything to correct, at once
  }
  if (fee && "error" in fee) return fee.error;
  const v = p.data;
  if (v.categoryId) {
    const ok = await db.memberCategory.count({ where: { id: v.categoryId, orgId: org.id } });
    if (!ok) return { error: "Invalid category." };
  }
  const data = {
    membershipCode: v.membershipCode,
    name: v.name,
    nickname: v.nickname ?? null,
    dob: parseDateInput(v.dob),
    gender: v.gender ?? null,
    bloodGroup: v.bloodGroup ?? null,
    maritalStatus: v.maritalStatus ?? null,
    spouseName: v.spouseName ?? null,
    children: v.children ?? null,
    mobile: cleanNumber(v.mobile),
    whatsapp: v.whatsapp ? cleanNumber(v.whatsapp) : null,
    email: v.email ?? null,
    address: v.address ?? null,
    locality: v.locality ?? null,
    emergencyContactName: v.emergencyContactName ?? null,
    emergencyContactNumber: v.emergencyContactNumber ? cleanNumber(v.emergencyContactNumber) : null,
    occupation: v.occupation ?? null,
    company: v.company ?? null,
    qualification: v.qualification ?? null,
    skills: v.skills ?? null,
    medicalCondition: v.medicalCondition ?? null,
    allergy: v.allergy ?? null,
    medication: v.medication ?? null,
    status: v.status,
    validTill: parseDateInput(v.validTill),
    categoryId: v.categoryId ?? null,
    notes: v.notes ?? null,
  };
  let memberId = id;
  const photo = fd.get("photo");
  let photoFileId: number | null = null;
  try {
    const existing = id ? await db.member.findFirst({ where: { id, orgId: org.id } }) : null;
    if (id && !existing) return { error: "Member not found." };
    // the photo first: if it is refused, nothing has been saved yet
    if (isFile(photo)) photoFileId = await saveUpload(photo, { orgId: org.id, module: "members", kind: "image", by: user.name });
    const withPhoto = photoFileId ? { photoFileId } : {};
    if (id && existing) {
      // the member may have updated their own profile while this form was open: never overwrite that with older details
      const r = await db.member.updateMany({
        where: { id, orgId: org.id, updatedAt: new Date(String(fd.get("version"))) },
        data: { ...data, ...withPhoto, ...(v.password ? { pinHash: await bcrypt.hash(v.password, 10), mustChangePin: true } : {}) },
      });
      if (!r.count) {
        await deleteUpload(photoFileId);
        return { error: `${existing.name}'s details were changed while this form was open (members can update their own profile). Open Edit Member again to see the latest details, then make your changes.` };
      }
      const replaced = photoFileId ? existing.photoFileId : null;
      photoFileId = null; // in use now: an error further down must not remove it
      await deleteUpload(replaced);
      await logActivity(org.id, "member", `Member details updated: ${v.name}${v.password ? " (new password set)" : ""}`, user.name);
    } else {
      const m = await db.member.create({
        data: { ...data, ...withPhoto, orgId: org.id, pinHash: v.password ? await bcrypt.hash(v.password, 10) : null, mustChangePin: true },
      });
      memberId = m.id;
      photoFileId = null;
      await logActivity(org.id, "member", `New member ${m.name} joined the club`, user.name);
    }
  } catch (e) {
    await deleteUpload(photoFileId);
    if (isUniqueError(e)) {
      const target = String((e as { meta?: { target?: unknown } }).meta?.target ?? "");
      return target.includes("mobile")
        ? { error: "Another member already uses this mobile number.", fieldErrors: { mobile: "Already registered" } }
        : { error: "This Membership ID is already used.", fieldErrors: { membershipCode: "Already used" } };
    }
    return { error: errMsg(e) };
  }
  // the member is saved by now: a problem with the fee must not look as if nothing was saved
  let feeNote = "";
  if (fee) {
    const ok = await applyFee(org, memberId!, fee, user.name).catch((e) => (console.error(e), false));
    if (!ok) {
      revalidatePath(`/o/${slug}/admin`, "layout");
      await flash(`${v.name} is saved, but the membership fee could not be recorded. Check the fee below and record it again.`, "error");
      redirect(`/o/${slug}/admin/members/${memberId}`);
    }
    feeNote = ` Membership fee ${inr(Number(fee.plan.amount))}: ${fee.pay ? "paid" : "not paid"}.`;
  }
  revalidatePath(`/o/${slug}/admin`, "layout");
  await flash(id ? `Member details updated.${feeNote}` : `Member added.${feeNote} ${v.password ? "Give them their mobile number and password, or use Copy invite in the members list." : "Use Copy invite in the members list to send their sign-in details."}`);
  redirect(`/o/${slug}/admin/members/${memberId}`);
}

export async function setMemberStatus(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "members:edit");
  const id = Number(fd.get("id"));
  const status = String(fd.get("status"));
  if (!["ACTIVE", "INACTIVE", "EXPIRED", "PENDING"].includes(status)) return;
  const m = await db.member.findFirst({ where: { id, orgId: org.id }, select: { name: true } });
  if (!m) return gone(slug, "member");
  await db.member.updateMany({ where: { id, orgId: org.id }, data: { status: status as "ACTIVE" } });
  await logActivity(org.id, "member", `${m.name} marked ${status.toLowerCase()}`, user.name);
  revalidatePath(`/o/${slug}/admin/members`);
  revalidatePath(`/o/${slug}/admin/members/${id}`);
  await flash(status === "ACTIVE" ? "Member activated." : `Member marked ${status.toLowerCase()}.`);
}

export async function resetMemberPin(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "members:edit");
  const p = zMemberPassword.safeParse(formObject(fd).password);
  if (!p.success) return { error: p.error.issues[0].message, fieldErrors: { password: p.error.issues[0].message } };
  const m = await db.member.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id }, select: { id: true, name: true } });
  if (!m) return { error: "Member not found." };
  await db.member.update({ where: { id: m.id }, data: { pinHash: await bcrypt.hash(p.data, 10), mustChangePin: true } });
  await logActivity(org.id, "member", `App password reset for ${m.name}`, user.name);
  return { ok: true, message: "Password reset. The member will be asked to set their own password at next login." };
}

export type InviteResult = { ok: true; text: string; whatsapp: string; name: string } | { ok: false; error: string };

/**
 * Members list › "Copy invite": gives the member a new random 6-digit temporary password (they must change it at
 * first sign-in) and returns a ready-to-paste WhatsApp message with the app link, mobile number and that password.
 * Any password the member set before stops working.
 */
export async function createMemberInvite(slug: string, memberId: number): Promise<InviteResult> {
  const { org, user } = await requireOrgAdmin(slug, "members:edit");
  const m = await db.member.findFirst({ where: { id: memberId, orgId: org.id } });
  if (!m) return { ok: false, error: "Member not found." };
  if (m.status === "INACTIVE") return { ok: false, error: `${m.name} is inactive. Activate the member first.` };

  const password = temporaryPassword();
  await db.member.update({ where: { id: m.id }, data: { pinHash: await bcrypt.hash(password, 10), mustChangePin: true } });
  await logActivity(org.id, "member", `App invite with a new temporary password copied for ${m.name}`, user.name);

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  const link = `${proto}://${host}/o/${org.slug}/app/login`;
  // WhatsApp formatting: *bold*, _italic_; the link is auto-linked by WhatsApp.
  const text = [
    `👋 Hi *${m.name}*,`,
    ``,
    `You're invited to the *${org.name}* member app 🎉`,
    `See notices, events, meetings and your payments, all in one place.`,
    ``,
    `📲 *Step 1 · Open this link*`,
    link,
    `_Open it in Chrome (Android) or Safari (iPhone)._`,
    ``,
    `⬇️ *Step 2 · Install the app*`,
    `Tap the *Install App* button, then tap *Install* in the pop-up.`,
    `_iPhone: tap Share ⬆️ › *Add to Home Screen*._`,
    `Then open the app from your home screen.`,
    ``,
    `🔐 *Step 3 · Sign in*`,
    `Mobile: *${m.mobile}*`,
    `Temporary password: *${password}*`,
    ``,
    `✅ *Step 4 · Set your own password*`,
    `You'll be asked to choose a new password the first time you sign in.`,
    ``,
    `━━━━━━━━━━━━━━━`,
    `🔒 _This password is only for you. Please don't share it with anyone._`,
    ``,
    `— ${org.name}`,
  ].join("\n");
  const digits = (m.whatsapp || m.mobile).replace(/[^0-9]/g, "");
  return { ok: true, text, whatsapp: digits.length === 10 ? `91${digits}` : digits, name: m.name };
}
