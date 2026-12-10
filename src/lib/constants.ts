export const APP_NAME = "CommunityOS";
export const APP_TAGLINE = "Connect • Manage • Grow";

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
export const GENDERS = ["Male", "Female", "Other"];
export const MARITAL = ["Single", "Married", "Widowed", "Divorced"];
export const QUALIFICATIONS = [
  "School",
  "Higher Secondary",
  "Diploma",
  "Graduate",
  "Post Graduate",
  "Doctorate",
  "Professional",
  "Other",
];
export const PAY_MODES = [
  { value: "CASH", label: "Cash" },
  { value: "GPAY", label: "UPI (Google Pay)" },
  { value: "UPI", label: "UPI (Other)" },
  { value: "BANK", label: "Bank Transfer" },
  { value: "CHEQUE", label: "Cheque" },
] as const;
export const DESIGNATIONS = [
  "Chairman",
  "President",
  "Vice President",
  "Secretary",
  "Joint Secretary",
  "Treasurer",
  "Convener",
  "Member",
];

export const DEFAULT_INCOME_CATEGORIES = [
  "Membership Fee",
  "Sponsorship",
  "Donation",
  "Event Collection",
  "Contribution",
  "Canteen Income",
  "Interest Income",
  "Merchandise",
  "Other Income",
];
export const DEFAULT_EXPENSE_CATEGORIES = [
  "Ground Maintenance",
  "Event Expense",
  "Equipment",
  "Purchase",
  "Printing & Publicity",
  "Utilities",
  "Meeting Expense",
  "Miscellaneous",
];

export function payModeLabel(m: string | null | undefined) {
  return PAY_MODES.find((p) => p.value === m)?.label ?? "—";
}
