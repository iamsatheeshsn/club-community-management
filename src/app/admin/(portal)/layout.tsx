import { AdminShell, type NavItem } from "@/components/admin-shell";
import { requireSuper } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fileUrl } from "@/lib/storage";
import { superNotifications } from "@/lib/notifications";
import { APP_NAME } from "@/lib/constants";
import { superLogout } from "@/server/auth";

export default async function SuperLayout({ children }: LayoutProps<"/admin">) {
  const s = await requireSuper();
  const me = await db.superAdmin.findUnique({ where: { id: s.uid }, select: { photoFileId: true } });
  const notifications = await superNotifications();
  const nav: NavItem[] = [
    { href: "/admin/organizations", label: "Organizations", icon: "orgs", section: "Platform" },
    { href: "/admin/subscriptions", label: "Subscription Payments", icon: "subscriptions", section: "Billing" },
    { href: "/admin/reports", label: "Reports", icon: "reports", section: "Billing" },
    { href: "/admin/settings", label: "Settings", icon: "settings", section: "Admin" },
  ];
  return (
    <AdminShell theme="platform" notifications={notifications} notifyUrl="/admin/live" notifyScope="platform" notifyAll="/admin/subscriptions" nav={nav} brand={{ name: APP_NAME }} user={{ name: s.name, role: "SaaS Admin", href: "/admin/settings", photo: fileUrl(me?.photoFileId) }} logout={superLogout}>
      {children}
    </AdminShell>
  );
}
