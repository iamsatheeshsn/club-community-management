import { ChangePasswordForm } from "@/components/password-form";
import { Card, CardHeader, DL, PageHeader } from "@/components/ui";
import { requireSuper } from "@/lib/auth/session";
import { changeSuperPassword } from "@/server/auth";

export const metadata = { title: "Settings" };

export default async function SuperSettingsPage() {
  const s = await requireSuper();
  return (
    <>
      <PageHeader title="Settings" subtitle="Your SaaS administrator account." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Account" />
          <div className="p-4">
            <DL cols={1} items={[["Name", s.name], ["Role", "SaaS Super Admin"]]} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Change Password" />
          <div className="p-4">
            <ChangePasswordForm action={changeSuperPassword} />
          </div>
        </Card>
      </div>
    </>
  );
}
