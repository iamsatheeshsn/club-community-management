import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { FEATURES } from "@/lib/permissions";
import { saveOrgUser } from "@/server/settings";
import { AdminUserForm } from "../../admin-user-form";

export const metadata = { title: "Add Admin User" };

export default async function NewAdminUserPage({ params }: PageProps<"/o/[slug]/admin/settings/users/new">) {
  const { slug } = await params;
  const { isAdmin, can } = await requireOrgAdmin(slug, "users:create", "page");
  const back = `/o/${slug}/admin/settings?tab=users`;
  return (
    <>
      <PageHeader title="Add Admin User" subtitle="Create a login for the admin portal and choose what this person can do." back={{ href: back, label: "Admin Users" }} />
      <AdminUserForm
        action={saveOrgUser.bind(null, slug, null)}
        isNew
        canGrantFull={isAdmin}
        grantable={isAdmin ? null : FEATURES.flatMap((f) => f.actions.map((a) => `${f.key}:${a}` as const)).filter((c) => can(c))}
        values={{ full: false, perms: [] }}
        cancelHref={back}
      />
    </>
  );
}
