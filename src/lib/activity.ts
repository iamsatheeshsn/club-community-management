// What the Activity Log records. Icons and colours for each kind are in src/components/activity.tsx.

export const ACTIVITY_KINDS = {
  member: "Members",
  fees: "Membership Fees",
  payment: "Payments",
  finance: "Finance",
  notice: "Notices",
  event: "Events",
  meeting: "Meetings",
  poll: "Polls",
  forum: "Discussions",
  committee: "Committees",
  settings: "Settings",
} as const;

export type ActivityKind = keyof typeof ACTIVITY_KINDS;
