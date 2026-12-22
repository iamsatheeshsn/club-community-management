import { AdminShell, type NavItem } from "@/components/admin-shell";
import { requireOrgAdmin } from "@/lib/auth/session";
import { orgNotifications } from "@/lib/notifications";
import { APP_NAME } from "@/lib/constants";
import type { Feature } from "@/lib/permissions";
import { fileUrl } from "@/lib/storage";
import { orgLogout } from "@/server/auth";

export default async function OrgAdminLayout({ children, params }: LayoutProps<"/o/[slug]/admin">) {
  const { slug } = await params;
  const { org, user, isAdmin, can } = await requireOrgAdmin(slug);
  const base = `/o/${slug}/admin`;
  const sees = (...f: Feature[]) => f.some((k) => can(`${k}:view`));
  // menu items appear only for features this admin user may view (pages enforce the same on the server)
  const all: (NavItem & { need?: Feature[] })[] = [
    { href: `${base}/dashboard`, label: "Dashboard", icon: "dashboard", section: "Overview" },
    { href: `${base}/members`, label: "Members", icon: "members", section: "People", need: ["members"] },
    { href: `${base}/membership-fees`, label: "Membership Fees", icon: "fees", section: "People", need: ["fees"] },
    { href: `${base}/committees`, label: "Committees", icon: "committees", section: "People", need: ["committees"] },
    { href: `${base}/notices`, label: "Notices", icon: "notices", section: "Engage", need: ["notices"] },
    { href: `${base}/events`, label: "Events", icon: "events", section: "Engage", need: ["events"] },
    { href: `${base}/meetings`, label: "Meetings", icon: "meetings", section: "Engage", need: ["meetings"] },
    { href: `${base}/polls`, label: "Polls", icon: "polls", section: "Engage", need: ["polls"] },
    { href: `${base}/forums`, label: "Discussion Forums", icon: "forums", section: "Engage", need: ["forums"] },
    { href: `${base}/finance`, label: "Finance", icon: "finance", section: "Money", need: ["finance", "bank"] },
    { href: `${base}/reports`, label: "Reports", icon: "reports", section: "Money", need: ["reports"] },
    { href: `${base}/activity`, label: "Activity Log", icon: "activity", section: "Admin", need: ["activity"] },
    { href: `${base}/settings`, label: "Settings", icon: "settings", section: "Admin" },
  ];
  const nav: NavItem[] = all.filter((n) => !n.need || sees(...n.need)).map(({ need: _n, ...n }) => (void _n, n));
  // alerts only for modules this user can open
  const AREA: Record<string, Feature> = { members: "members", "membership-fees": "fees", events: "registrations", meetings: "meetings", notices: "notices", finance: "finance" };
  const notifications = (await orgNotifications(org)).filter((n) => {
    const area = n.href?.split(`${base}/`)[1]?.split(/[/?]/)[0];
    return !area || !AREA[area] || sees(AREA[area]);
  });
  return (
    <AdminShell
      nav={nav}
      brand={{ name: APP_NAME }}
      orgChip={{ name: org.name, logo: fileUrl(org.logoFileId) }}
      user={{ name: user.name, role: isAdmin ? "Organization Admin" : "Admin User", href: `${base}/settings?tab=account`, photo: fileUrl(user.photoFileId) }}
      logout={orgLogout}
      searchAction={`${base}/members`}
      notifications={notifications}
      notifyScope={`org-${org.id}-${user.id}`}
    >
      {children}
    </AdminShell>
  );
}
