import { AdminShell, type NavItem } from "@/components/admin-shell";
import { requireOrgAdmin } from "@/lib/auth/session";
import { orgNotifications } from "@/lib/notifications";
import { APP_NAME } from "@/lib/constants";
import { ROLE_LABELS } from "@/lib/permissions";
import { fileUrl } from "@/lib/storage";
import { orgLogout } from "@/server/auth";

export default async function OrgAdminLayout({ children, params }: LayoutProps<"/o/[slug]/admin">) {
  const { slug } = await params;
  const { org, user, role } = await requireOrgAdmin(slug);
  const base = `/o/${slug}/admin`;
  const notifications = await orgNotifications(org);
  const nav: NavItem[] = [
    { href: `${base}/dashboard`, label: "Dashboard", icon: "dashboard", section: "Overview" },
    { href: `${base}/members`, label: "Members", icon: "members", section: "People" },
    { href: `${base}/membership-fees`, label: "Membership Fees", icon: "fees", section: "People" },
    { href: `${base}/committees`, label: "Committees", icon: "committees", section: "People" },
    { href: `${base}/notices`, label: "Notices", icon: "notices", section: "Engage" },
    { href: `${base}/events`, label: "Events", icon: "events", section: "Engage" },
    { href: `${base}/meetings`, label: "Meetings", icon: "meetings", section: "Engage" },
    { href: `${base}/finance`, label: "Finance", icon: "finance", section: "Money" },
    { href: `${base}/reports`, label: "Reports", icon: "reports", section: "Money" },
    { href: `${base}/settings`, label: "Settings", icon: "settings", section: "Admin" },
  ];
  return (
    <AdminShell
      nav={nav}
      brand={{ name: APP_NAME }}
      orgChip={{ name: org.name, logo: fileUrl(org.logoFileId) }}
      user={{ name: user.name, role: ROLE_LABELS[role], href: `${base}/settings?tab=account`, photo: fileUrl(user.photoFileId) }}
      logout={orgLogout}
      searchAction={`${base}/members`}
      notifications={notifications}
      notifyScope={`org-${org.id}-${user.id}`}
    >
      {children}
    </AdminShell>
  );
}
