import { CalendarDays, FileText, IndianRupee, Megaphone, MessagesSquare, ReceiptText, Settings, Users, UsersRound, Vote, Wallet, type LucideIcon } from "lucide-react";
import type { ActivityKind } from "@/lib/activity";
import type { Tone } from "./ui";

/** Icon and colour of each kind of activity (dashboard list and Activity Log). */
const LOOK: Record<ActivityKind, { icon: LucideIcon; tone: Tone }> = {
  member: { icon: Users, tone: "sky" },
  fees: { icon: ReceiptText, tone: "violet" },
  payment: { icon: IndianRupee, tone: "green" },
  finance: { icon: Wallet, tone: "rose" },
  notice: { icon: Megaphone, tone: "amber" },
  event: { icon: CalendarDays, tone: "green" },
  meeting: { icon: FileText, tone: "blue" },
  poll: { icon: Vote, tone: "violet" },
  forum: { icon: MessagesSquare, tone: "sky" },
  committee: { icon: UsersRound, tone: "amber" },
  settings: { icon: Settings, tone: "slate" },
};

export function activityLook(kind: string) {
  return LOOK[kind as ActivityKind] ?? LOOK.settings;
}
