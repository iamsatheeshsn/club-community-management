// Feature-based permissions for organization admin users.
// Each admin user has their own set of (feature, action) pairs, stored on OrgUser.permissions as
// {"members":["view","create"],...}. A null set means full access (the organization's administrators).
// Pages check "view" (src/lib/auth/session.ts → requireOrgAdmin), server actions and API routes check the
// action they perform, and the navigation only lists features the user can view.

export type Action = "view" | "create" | "edit" | "delete";
export const ACTIONS: { key: Action; label: string }[] = [
  { key: "view", label: "View" },
  { key: "create", label: "Create" },
  { key: "edit", label: "Edit" },
  { key: "delete", label: "Deactivate" },
];

const ALL: Action[] = ["view", "create", "edit", "delete"];

export const MODULES = [
  {
    key: "people",
    label: "People",
    features: [
      { key: "members", label: "Members", hint: "Member records, photos, PINs and invites", actions: ALL },
      { key: "fees", label: "Membership Fees", hint: "Fee amount (in Settings), fee payments and contributions (in Members)", actions: ALL },
      { key: "committees", label: "Committees", hint: "Committees and their members", actions: ALL },
    ],
  },
  {
    key: "engage",
    label: "Engage",
    features: [
      { key: "notices", label: "Notices", hint: "Notices and attachments", actions: ALL },
      { key: "events", label: "Events", hint: "Events, banners and attachments", actions: ALL },
      { key: "registrations", label: "Event Registrations", hint: "Register members, mark payments", actions: ALL },
      { key: "meetings", label: "Meetings", hint: "Meetings, agenda, attendance and minutes", actions: ALL },
      { key: "polls", label: "Polls", hint: "Create polls, close them and see who voted", actions: ALL },
      { key: "forums", label: "Discussion Forums", hint: "Start and reply (Create), pin and lock (Edit), deactivate posts (Deactivate)", actions: ALL },
    ],
  },
  {
    key: "money",
    label: "Money",
    features: [
      { key: "finance", label: "Income & Expense", hint: "Income, expense and the ledger. Editing or deactivating income also updates the fee, contribution or event payment it came from", actions: ALL },
      { key: "bank", label: "Bank Reconciliation", hint: "Bank statements", actions: ALL },
      { key: "reports", label: "Reports", hint: "Reports and PDF downloads", actions: ["view"] as Action[] },
    ],
  },
  {
    key: "admin",
    label: "Admin",
    features: [
      { key: "masterdata", label: "Master Data", hint: "Member, income and expense categories, sub categories, committee designations and payment modes", actions: ALL },
      { key: "settings", label: "Organization Settings", hint: "Profile, payment details and opening balances", actions: ["view", "edit"] as Action[] },
      { key: "users", label: "Admin Users", hint: "Admin users and their permissions", actions: ALL },
      { key: "activity", label: "Activity Log", hint: "Who did what and when, across every feature", actions: ["view"] as Action[] },
    ],
  },
] as const satisfies readonly { key: string; label: string; features: readonly { key: string; label: string; hint: string; actions: readonly Action[] }[] }[];

export type Feature = (typeof MODULES)[number]["features"][number]["key"];
export const FEATURES = (MODULES as readonly { features: readonly unknown[] }[]).flatMap((m) => m.features) as { key: Feature; label: string; hint: string; actions: readonly Action[] }[];
export const FEATURE_KEYS = FEATURES.map((f) => f.key);

/** A feature + action, written "members:create". */
export type Capability = `${Feature}:${Action}`;

/** null = full access. */
export type PermissionSet = Partial<Record<Feature, Action[]>> | null;

/** Keeps only known features and the actions each feature supports; anything else in stored JSON is ignored. */
export function normalizePermissions(raw: unknown): PermissionSet {
  if (raw === null || raw === undefined) return null;
  const out: Partial<Record<Feature, Action[]>> = {};
  if (typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const f of FEATURES) {
    const v = (raw as Record<string, unknown>)[f.key];
    if (!Array.isArray(v)) continue;
    let acts = f.actions.filter((a) => v.includes(a));
    // creating, editing or deleting something you cannot see makes no sense
    if (acts.length && !acts.includes("view")) acts = ["view", ...acts];
    if (acts.length) out[f.key] = acts;
  }
  return out;
}

export function can(perms: PermissionSet, cap: Capability): boolean {
  if (perms === null) return true;
  const [feature, action] = cap.split(":") as [Feature, Action];
  return perms[feature]?.includes(action) ?? false;
}

export function fullPermissions(): Partial<Record<Feature, Action[]>> {
  return Object.fromEntries(FEATURES.map((f) => [f.key, [...f.actions]]));
}

/** Short summary for the users list: "Full access", "No access", "View only · 12 features" or
 *  "Manages Membership Fees, Finance +2 · 8 view-only". */
export function permissionSummary(perms: PermissionSet): string {
  if (perms === null) return "Full access";
  const on = FEATURES.filter((f) => perms[f.key]?.length);
  if (!on.length) return "No access";
  const manages = on.filter((f) => perms[f.key]!.some((a) => a !== "view")).map((f) => f.label);
  const viewOnly = on.length - manages.length;
  if (!manages.length) return `View only · ${on.length} feature${on.length === 1 ? "" : "s"}`;
  const names = manages.length <= 2 ? manages.join(", ") : `${manages.slice(0, 2).join(", ")} +${manages.length - 2}`;
  return viewOnly ? `Manages ${names} · ${viewOnly} view-only` : `Manages ${names}`;
}
