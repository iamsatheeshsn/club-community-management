"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { errMsg, fieldErrors, formObject, zReq, type ActionResult } from "@/lib/action";
import { requireMember } from "@/lib/auth/session";
import { BLOOD_GROUPS, GENDERS, MARITAL, QUALIFICATIONS } from "@/lib/constants";
import { db } from "@/lib/db";
import { flash } from "@/lib/flash";
import { dateInput, parseDateInput } from "@/lib/format";
import { cleanNumber, PERSONAL_LABELS, personalFields } from "@/lib/member-fields";
import { logActivity } from "@/lib/org";
import { deleteUpload, isFile, saveUpload } from "@/lib/storage";

// Only these fields are read from the form. Membership ID, mobile (the login), category, status, validity, fees,
// committee roles and the admin's notes are not in it, so a member cannot change them whatever they send.
const schema = z.object({ name: zReq("Full name", 120), ...personalFields });
type Key = keyof z.infer<typeof schema>;

const CHOICES: Partial<Record<Key, readonly string[]>> = { gender: GENDERS, bloodGroup: BLOOD_GROUPS, maritalStatus: MARITAL, qualification: QUALIFICATIONS };
const MEDICAL = new Set<Key>(["medicalCondition", "allergy", "medication"]);

/** My Profile › Edit Profile: the signed-in member updates their own details. Blank fields keep what is saved. */
export async function updateMyProfile(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, member } = await requireMember(slug); // always the member who is signed in; no id is accepted
  if (member.mustChangePin) redirect(`/o/${slug}/app/pin`);
  const p = schema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  if (fd.get("version") !== member.updatedAt.toISOString())
    return { error: "Your profile was changed somewhere else while this form was open. Go back and open Edit Profile again to see the latest details." };

  const changes: Record<string, unknown> = {};
  const changed: Key[] = [];
  const kept: Key[] = [];
  for (const key of Object.keys(PERSONAL_LABELS) as Key[]) {
    const current = key === "dob" ? dateInput(member.dob) || null : member[key];
    let next = p.data[key];
    if (next === undefined) {
      if (fd.has(key) && current !== null && current !== "") kept.push(key);
      continue;
    }
    if (key === "whatsapp" || key === "emergencyContactNumber") next = cleanNumber(String(next));
    if (next === current) continue;
    if (CHOICES[key] && !CHOICES[key].includes(String(next))) return { error: "Please correct the highlighted fields.", fieldErrors: { [key]: "Choose one from the list" } };
    changes[key] = key === "dob" ? parseDateInput(String(next)) : next;
    changed.push(key);
  }

  const photo = fd.get("photo");
  let photoFileId: number | null = null;
  let saved = false;
  try {
    if (isFile(photo)) photoFileId = await saveUpload(photo, { orgId: org.id, module: "members", kind: "image", by: member.name });
    if (changed.length || photoFileId) {
      const r = await db.member.updateMany({
        where: { id: member.id, orgId: org.id, updatedAt: member.updatedAt },
        data: { ...changes, ...(photoFileId ? { photoFileId } : {}) } as Prisma.MemberUpdateManyMutationInput,
      });
      if (!r.count) {
        await deleteUpload(photoFileId);
        return { error: "Your profile was changed somewhere else at the same moment. Open Edit Profile again and retry." };
      }
      saved = true;
      if (photoFileId) await deleteUpload(member.photoFileId);
      const what = [...new Set([...(photoFileId ? ["Photo"] : []), ...changed.map((k) => (MEDICAL.has(k) ? "Medical details" : PERSONAL_LABELS[k]))])];
      await logActivity(org.id, "member", `${member.name} updated their profile: ${what.join(", ")}`, member.name, "member");
    }
  } catch (e) {
    if (!saved) await deleteUpload(photoFileId);
    if (e instanceof Error && e.name === "UploadError") return { error: e.message, fieldErrors: { photo: e.message } };
    return { error: errMsg(e) };
  }
  const note = kept.length ? ` Left blank, so the saved details were kept: ${kept.map((k) => PERSONAL_LABELS[k].toLowerCase()).join(", ")}. Ask your admin to remove them.` : "";
  revalidatePath(`/o/${slug}/admin`, "layout");
  revalidatePath(`/o/${slug}/app`, "layout");
  await flash(`${changed.length || photoFileId ? "Your profile has been updated." : "Nothing was changed."}${note}`, changed.length || photoFileId ? undefined : "info");
  redirect(`/o/${slug}/app/profile`);
}
