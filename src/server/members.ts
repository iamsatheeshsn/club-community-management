"use server";

import { flash } from "@/lib/flash";
import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, isUniqueError, zDate, zMobile, zOpt, zReq, type ActionResult } from "@/lib/action";
import { parseDateInput } from "@/lib/format";
import { logActivity } from "@/lib/org";
import { deleteUpload, isFile, saveUpload } from "@/lib/storage";

const memberSchema = z.object({
  membershipCode: zReq("Membership ID", 40),
  name: zReq("Name", 120),
  nickname: zOpt(80),
  dob: zDate("Date of birth"),
  gender: zOpt(20),
  bloodGroup: zOpt(5),
  maritalStatus: zOpt(20),
  spouseName: zOpt(120),
  children: z.coerce.number().int().min(0).max(30).optional(),
  mobile: zMobile(),
  whatsapp: z.string().regex(/^\+?[0-9 ]{10,15}$/, "Invalid WhatsApp number").optional(),
  email: z.email("Invalid email").max(160).optional(),
  address: zReq("Full address", 1000),
  locality: zReq("Locality", 120),
  emergencyContactName: zReq("Emergency contact person", 120),
  emergencyContactNumber: z.string({ error: "Emergency contact number is required" }).regex(/^\+?[0-9 ]{6,15}$/, "Invalid number"),
  occupation: zOpt(120),
  company: zOpt(160),
  qualification: zOpt(120),
  skills: zOpt(255),
  medicalCondition: zOpt(2000),
  allergy: zOpt(2000),
  medication: zOpt(2000),
  status: z.enum(["ACTIVE", "INACTIVE", "EXPIRED", "PENDING"]),
  validTill: zDate("Membership valid till"),
  categoryId: z.coerce.number().int().optional(),
  notes: zOpt(4000),
  pin: z.string().regex(/^\d{4,6}$/, "PIN must be 4–6 digits").optional(),
});

const clean = (m: string) => m.replace(/\s+/g, "");

export async function saveMember(slug: string, id: number | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, id ? "members:edit" : "members:create");
  const p = memberSchema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const v = p.data;
  if (!id && !v.pin) return { error: "Set an initial PIN for the member app.", fieldErrors: { pin: "Required for new members" } };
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
    mobile: clean(v.mobile),
    whatsapp: v.whatsapp ? clean(v.whatsapp) : null,
    email: v.email ?? null,
    address: v.address,
    locality: v.locality,
    emergencyContactName: v.emergencyContactName,
    emergencyContactNumber: clean(v.emergencyContactNumber),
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
  try {
    if (id) {
      const existing = await db.member.findFirst({ where: { id, orgId: org.id } });
      if (!existing) return { error: "Member not found." };
      await db.member.update({
        where: { id },
        data: { ...data, ...(v.pin ? { pinHash: await bcrypt.hash(v.pin, 10), mustChangePin: true } : {}) },
      });
    } else {
      const m = await db.member.create({
        data: { ...data, orgId: org.id, pinHash: await bcrypt.hash(v.pin!, 10), mustChangePin: true },
      });
      memberId = m.id;
      await logActivity(org.id, "member", `New member ${m.name} joined the club`);
    }
    const photo = fd.get("photo");
    if (isFile(photo)) {
      const old = await db.member.findUnique({ where: { id: memberId! }, select: { photoFileId: true } });
      const fileId = await saveUpload(photo, { orgId: org.id, module: "members", kind: "image", by: user.name });
      await db.member.update({ where: { id: memberId! }, data: { photoFileId: fileId } });
      await deleteUpload(old?.photoFileId);
    }
  } catch (e) {
    if (isUniqueError(e)) {
      const target = String((e as { meta?: { target?: unknown } }).meta?.target ?? "");
      return target.includes("mobile")
        ? { error: "Another member already uses this mobile number.", fieldErrors: { mobile: "Already registered" } }
        : { error: "This Membership ID is already used.", fieldErrors: { membershipCode: "Already used" } };
    }
    return { error: errMsg(e) };
  }
  revalidatePath(`/o/${slug}/admin/members`);
  await flash(id ? "Member details updated." : "Member added successfully.");
  redirect(`/o/${slug}/admin/members/${memberId}`);
}

export async function setMemberStatus(slug: string, fd: FormData) {
  const { org } = await requireOrgAdmin(slug, "members:edit");
  const id = Number(fd.get("id"));
  const status = String(fd.get("status"));
  if (!["ACTIVE", "INACTIVE", "EXPIRED", "PENDING"].includes(status)) return;
  await db.member.updateMany({ where: { id, orgId: org.id }, data: { status: status as "ACTIVE" } });
  revalidatePath(`/o/${slug}/admin/members`);
  revalidatePath(`/o/${slug}/admin/members/${id}`);
  await flash(status === "ACTIVE" ? "Member activated." : `Member marked ${status.toLowerCase()}.`);
}

export async function resetMemberPin(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org } = await requireOrgAdmin(slug, "members:edit");
  const pin = String(fd.get("pin") ?? "");
  if (!/^\d{4,6}$/.test(pin)) return { error: "PIN must be 4–6 digits." };
  const r = await db.member.updateMany({
    where: { id: Number(fd.get("id")), orgId: org.id },
    data: { pinHash: await bcrypt.hash(pin, 10), mustChangePin: true },
  });
  if (!r.count) return { error: "Member not found." };
  return { ok: true, message: "PIN reset. The member will be asked to set a new PIN at next login." };
}

export type InviteResult = { ok: true; text: string; whatsapp: string; name: string } | { ok: false; error: string };

/**
 * Members list › "Copy invite": gives the member a new random 4-digit temporary PIN (they must change it at
 * first sign-in) and returns a ready-to-paste WhatsApp message with the app link, mobile number and that PIN.
 * Any PIN the member set before stops working.
 */
export async function createMemberInvite(slug: string, memberId: number): Promise<InviteResult> {
  const { org, user } = await requireOrgAdmin(slug, "members:edit");
  const m = await db.member.findFirst({ where: { id: memberId, orgId: org.id } });
  if (!m) return { ok: false, error: "Member not found." };
  if (m.status === "INACTIVE") return { ok: false, error: `${m.name} is inactive. Activate the member first.` };

  const pin = String(randomInt(0, 10_000)).padStart(4, "0");
  await db.member.update({ where: { id: m.id }, data: { pinHash: await bcrypt.hash(pin, 10), mustChangePin: true } });
  await logActivity(org.id, "member", `${user.name} copied an app invite with a new temporary PIN for ${m.name}`);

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
    `Temporary PIN: *${pin}*`,
    ``,
    `✅ *Step 4 · Set your own PIN*`,
    `You'll be asked to choose a new PIN the first time you sign in.`,
    ``,
    `━━━━━━━━━━━━━━━`,
    `🔒 _This PIN is only for you. Please don't share it with anyone._`,
    ``,
    `— ${org.name}`,
  ].join("\n");
  const digits = (m.whatsapp || m.mobile).replace(/[^0-9]/g, "");
  return { ok: true, text, whatsapp: digits.length === 10 ? `91${digits}` : digits, name: m.name };
}
