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
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Account" />
          <div className="p-5">
            <DL cols={1} items={[["Name", s.name], ["Role", "SaaS Super Admin"]]} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Change Password" />
          <div className="p-5">
            <ChangePasswordForm action={changeSuperPassword} />
          </div>
        </Card>
      </div>
    </>
  );
}
