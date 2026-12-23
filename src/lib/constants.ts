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
/** Modes of the SaaS subscription payments (platform admin). Clubs have their own list: see DEFAULT_PAY_MODES. */
export const PAY_MODES = [
  { value: "CASH", label: "Cash" },
  { value: "GPAY", label: "UPI (Google Pay)" },
  { value: "UPI", label: "UPI (Other)" },
  { value: "BANK", label: "Bank Transfer" },
  { value: "CHEQUE", label: "Cheque" },
] as const;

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
/** Automatic income (fees, event payments, contributions) finds its category by these names, so they can't be renamed. */
const AUTO_INCOME_CATEGORIES = ["membership fee", "event collection", "contribution"];
export const isAutoIncomeCategory = (name: string) => AUTO_INCOME_CATEGORIES.includes(name.trim().toLowerCase());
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

/** Payment modes every organization starts with (Settings › Master Data can add, rename or remove them). */
export const DEFAULT_PAY_MODES = [
  { code: "CASH", name: "Cash", account: "CASH" },
  { code: "UPI", name: "UPI", account: "BANK" },
  { code: "GPAY", name: "GPay", account: "BANK" },
  { code: "BANK", name: "Bank Transfer", account: "BANK" },
  { code: "CHEQUE", name: "Cheque", account: "BANK" },
] as const;
export const payModeRows = (orgId: number) => DEFAULT_PAY_MODES.map((m, i) => ({ orgId, ...m, sortOrder: (i + 1) * 10 }));
export type PayModeOption = { code: string; name: string; account: "BANK" | "CASH" };

/** The name of a stored mode. `modes` are the club's own (lib/pay-modes). */
export function payModeLabel(code: string | null | undefined, modes: readonly { code: string; name: string }[]) {
  return code ? (modes.find((m) => m.code === code)?.name ?? code) : "—";
}

/** Committee designations every organization starts with (Settings › Master Data can add or remove them). */
export const DEFAULT_DESIGNATIONS = ["President", "Chairman", "Vice President", "Secretary", "Joint Secretary", "Treasurer", "Committee Member"];

/** Rows that start an organization's designation list: the defaults, then any other designation its committees
 *  already use (case-insensitive, so the unique name index never trips). */
export function designationRows(orgId: number, used: string[]) {
  const seen = new Set(DEFAULT_DESIGNATIONS.map((d) => d.toLowerCase()));
  const extra: string[] = [];
  for (const raw of used) {
    const name = raw.trim().slice(0, 60);
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      extra.push(name);
    }
  }
  return [...DEFAULT_DESIGNATIONS.map((name, i) => ({ orgId, name, sortOrder: (i + 1) * 10 })), ...extra.map((name) => ({ orgId, name, sortOrder: 100 }))];
}
