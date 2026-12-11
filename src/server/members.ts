"use server";

import { flash } from "@/lib/flash";
import bcrypt from "bcryptjs";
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
  const { org, user } = await requireOrgAdmin(slug, "members:write");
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
  const { org } = await requireOrgAdmin(slug, "members:write");
  const id = Number(fd.get("id"));
  const status = String(fd.get("status"));
  if (!["ACTIVE", "INACTIVE", "EXPIRED", "PENDING"].includes(status)) return;
  await db.member.updateMany({ where: { id, orgId: org.id }, data: { status: status as "ACTIVE" } });
  revalidatePath(`/o/${slug}/admin/members`);
  revalidatePath(`/o/${slug}/admin/members/${id}`);
  await flash(status === "ACTIVE" ? "Member activated." : `Member marked ${status.toLowerCase()}.`);
}

export async function resetMemberPin(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org } = await requireOrgAdmin(slug, "members:write");
  const pin = String(fd.get("pin") ?? "");
  if (!/^\d{4,6}$/.test(pin)) return { error: "PIN must be 4–6 digits." };
  const r = await db.member.updateMany({
    where: { id: Number(fd.get("id")), orgId: org.id },
    data: { pinHash: await bcrypt.hash(pin, 10), mustChangePin: true },
  });
  if (!r.count) return { error: "Member not found." };
  return { ok: true, message: "PIN reset. The member will be asked to set a new PIN at next login." };
}
