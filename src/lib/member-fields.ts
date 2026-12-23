// Validation and labels of the member details that both the admin form and the member's own Edit Profile use.
import { z } from "zod";
import { zOpt, zReq } from "@/lib/action";
import { dateInput, todayUTC } from "@/lib/format";

/** Digits only (numbers are typed with spaces). */
export const cleanNumber = (m: string) => m.replace(/\s+/g, "");

/** Member app password. PINs set before passwords were introduced (4–6 digits) still sign in. */
export const PASSWORD_MIN = 6;
export const zMemberPassword = z.string({ error: "Enter a password" }).min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters`).max(64, "Password must be at most 64 characters");

/** Everything a member may fill in or correct themselves. All optional in the admin form;
 *  ownProfileFields has the stricter rules of the member app. The name and membership details are not here on purpose: only an admin changes them. */
export const personalFields = {
  nickname: zOpt(80),
  dob: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date")
    .refine((v) => v >= "1900-01-01" && v <= dateInput(todayUTC()), "Date of birth cannot be in the future")
    .optional(),
  gender: zOpt(20),
  bloodGroup: zOpt(5),
  maritalStatus: zOpt(20),
  spouseName: zOpt(120),
  children: z.coerce.number({ error: "Enter a number" }).int("Enter a whole number").min(0, "Cannot be negative").max(30, "Enter 30 or less").optional(),
  whatsapp: z.string().regex(/^\+?[0-9 ]{10,15}$/, "WhatsApp number must be 10–15 digits").optional(),
  email: z.email("Enter a valid email address").max(160).optional(),
  address: zOpt(1000),
  locality: zOpt(120),
  emergencyContactName: zOpt(120),
  emergencyContactNumber: z.string().regex(/^\+?[0-9 ]{6,15}$/, "Enter a valid phone number").optional(),
  occupation: zOpt(120),
  company: zOpt(160),
  qualification: zOpt(120),
  skills: zOpt(255),
  medicalCondition: zOpt(2000),
  allergy: zOpt(2000),
  medication: zOpt(2000),
};

/** The member's own Edit Profile: same as above, but an emergency contact must be given. */
export const ownProfileFields = {
  ...personalFields,
  emergencyContactName: zReq("Contact person", 120),
  emergencyContactNumber: z.string({ error: "Contact number is required" }).regex(/^\+?[0-9 ]{6,15}$/, "Enter a valid phone number"),
};

export const PERSONAL_LABELS: Record<keyof typeof personalFields, string> = {
  nickname: "Nickname",
  dob: "Date of birth",
  gender: "Gender",
  bloodGroup: "Blood group",
  maritalStatus: "Marital status",
  spouseName: "Spouse name",
  children: "Children",
  whatsapp: "WhatsApp number",
  email: "Email",
  address: "Address",
  locality: "Locality",
  emergencyContactName: "Emergency contact",
  emergencyContactNumber: "Emergency number",
  occupation: "Occupation",
  company: "Company",
  qualification: "Qualification",
  skills: "Skills",
  medicalCondition: "Medical condition",
  allergy: "Allergy",
  medication: "Medication",
};

/** What counts towards "profile complete" in the member app. Address and locality are left out:
 *  not every member gives them, so the app must not keep asking. */
const COMPLETE = [
  ["photoFileId", "photo"],
  ["dob", "date of birth"],
  ["gender", "gender"],
  ["bloodGroup", "blood group"],
  ["email", "email"],
  ["occupation", "occupation"],
  ["emergencyContactName", "emergency contact person"],
  ["emergencyContactNumber", "emergency contact number"],
] as const;

export function profileProgress(m: Record<(typeof COMPLETE)[number][0], unknown>) {
  const missing = COMPLETE.filter(([k]) => m[k] === null || m[k] === undefined || m[k] === "").map(([, label]) => label);
  return { percent: Math.round(((COMPLETE.length - missing.length) / COMPLETE.length) * 100), missing };
}
