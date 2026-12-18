import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  CreditCard,
  FileText,
  Home,
  IndianRupee,
  LayoutDashboard,
  Megaphone,
  MessagesSquare,
  Settings,
  UserRound,
  Users,
  UsersRound,
  Vote,
  Wallet,
  type LucideIcon,
} from "lucide-react";

// Icons referenced by name so server components can describe nav items for client shells.
export const ICONS = {
  dashboard: LayoutDashboard,
  home: Home,
  orgs: Building2,
  subscriptions: CreditCard,
  members: Users,
  fees: IndianRupee,
  notices: Megaphone,
  finance: Wallet,
  committees: UsersRound,
  meetings: FileText,
  events: CalendarDays,
  polls: Vote,
  forums: MessagesSquare,
  reports: BarChart3,
  settings: Settings,
  profile: UserRound,
  bell: Bell,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;
