// Role → capability map for organization admin users.
export type OrgRoleName = "ORG_ADMIN" | "TREASURER" | "SECRETARY" | "VIEWER";

export type Capability =
  | "members:write"
  | "notices:write"
  | "finance:write"
  | "fees:write"
  | "committees:write"
  | "meetings:write"
  | "events:write"
  | "events:payments"
  | "settings:write"
  | "users:write";

const ROLE_CAPS: Record<OrgRoleName, Capability[]> = {
  ORG_ADMIN: [
    "members:write",
    "notices:write",
    "finance:write",
    "fees:write",
    "committees:write",
    "meetings:write",
    "events:write",
    "events:payments",
    "settings:write",
    "users:write",
  ],
  TREASURER: ["finance:write", "fees:write", "events:payments"],
  SECRETARY: ["members:write", "notices:write", "committees:write", "meetings:write", "events:write"],
  VIEWER: [],
};

export function can(role: OrgRoleName, cap: Capability): boolean {
  return ROLE_CAPS[role]?.includes(cap) ?? false;
}

export const ROLE_LABELS: Record<OrgRoleName, string> = {
  ORG_ADMIN: "Organization Admin",
  TREASURER: "Treasurer",
  SECRETARY: "Secretary",
  VIEWER: "Viewer (read-only)",
};
