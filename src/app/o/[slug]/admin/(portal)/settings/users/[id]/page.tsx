import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { FEATURES, normalizePermissions } from "@/lib/permissions";
import { saveOrgUser } from "@/server/settings";
import { AdminUserForm } from "../../admin-user-form";

export const metadata = { title: "Edit Admin User" };

export default async function EditAdminUserPage({ params }: PageProps<"/o/[slug]/admin/settings/users/[id]">) {
  const { slug, id } = await params;
  const { org, user: me, isAdmin, can } = await requireOrgAdmin(slug, "users:edit", "page");
  const u = await db.orgUser.findFirst({ where: { id: Number(id) || 0, orgId: org.id } });
  if (!u) notFound();
  const perms = normalizePermissions(u.permissions);
  const back = `/o/${slug}/admin/settings?tab=users`;
  return (
    <>
      <PageHeader title={`Edit ${u.name}`} subtitle={`@${u.username} · change details, password and permissions.`} back={{ href: back, label: "Admin Users" }} />
      <AdminUserForm
        action={saveOrgUser.bind(null, slug, u.id)}
        isNew={false}
        isSelf={u.id === me.id || (perms === null && !isAdmin)}
        canGrantFull={isAdmin}
        grantable={isAdmin ? null : FEATURES.flatMap((f) => f.actions.map((a) => `${f.key}:${a}` as const)).filter((c) => can(c))}
        values={{
          name: u.name,
          username: u.username,
          mobile: u.mobile ?? "",
          full: perms === null,
          perms: perms === null ? [] : Object.entries(perms).flatMap(([f, acts]) => (acts ?? []).map((a) => `${f}:${a}`)),
        }}
        cancelHref={back}
      />
    </>
  );
}
