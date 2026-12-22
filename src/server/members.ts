"use server";

import { gone } from "@/lib/gone";
import { flash } from "@/lib/flash";
import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, isUniqueError, zMobile, zOpt, zReq, type ActionResult } from "@/lib/action";
import { parseDateInput } from "@/lib/format";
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

export async function saveMember(slug: string, id: number | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, id ? "members:edit" : "members:create");
  const p = memberSchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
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
  revalidatePath(`/o/${slug}/admin/members`);
  await flash(id ? "Member details updated." : `Member added. ${v.password ? "Give them their mobile number and password, or use Copy invite in the members list." : "Use Copy invite in the members list to send their sign-in details."}`);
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
