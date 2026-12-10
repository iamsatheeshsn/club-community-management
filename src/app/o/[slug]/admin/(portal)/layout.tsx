import { AdminShell, type NavItem } from "@/components/admin-shell";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { APP_NAME } from "@/lib/constants";
import { ROLE_LABELS } from "@/lib/permissions";
import { fileUrl } from "@/lib/storage";
import { orgLogout } from "@/server/auth";

export default async function OrgAdminLayout({ children, params }: LayoutProps<"/o/[slug]/admin">) {
  const { slug } = await params;
  const { org, user, role } = await requireOrgAdmin(slug);
  const base = `/o/${slug}/admin`;
  const pendingVerify = await db.eventRegistration.count({ where: { orgId: org.id, paymentStatus: "PENDING_VERIFICATION" } });
  const nav: NavItem[] = [
    { href: `${base}/dashboard`, label: "Dashboard", icon: "dashboard" },
    { href: `${base}/members`, label: "Members", icon: "members" },
    { href: `${base}/membership-fees`, label: "Membership Fees", icon: "fees" },
    { href: `${base}/notices`, label: "Notices", icon: "notices" },
    { href: `${base}/events`, label: "Events", icon: "events" },
    { href: `${base}/meetings`, label: "Meetings", icon: "meetings" },
    { href: `${base}/committees`, label: "Committees", icon: "committees" },
    { href: `${base}/finance`, label: "Finance", icon: "finance" },
    { href: `${base}/reports`, label: "Reports", icon: "reports" },
    { href: `${base}/settings`, label: "Settings", icon: "settings" },
  ];
  return (
    <AdminShell
      nav={nav}
      brand={{ name: APP_NAME }}
      orgChip={{ name: org.name, logo: fileUrl(org.logoFileId) }}
      user={{ name: user.name, role: ROLE_LABELS[role], href: `${base}/settings?tab=account` }}
      logout={orgLogout}
      searchAction={`${base}/members`}
      notifications={pendingVerify}
    >
      {children}
    </AdminShell>
  );
}
