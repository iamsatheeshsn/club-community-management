import { PageHeader } from "@/components/ui";
import { saveOrganization } from "@/server/super";
import { OrgForm } from "../org-form";

export const metadata = { title: "Add Organization" };

export default function NewOrgPage() {
  return (
    <>
      <PageHeader title="Add Organization" subtitle="Create a new organization account and configure its subscription details." back={{ href: "/admin/organizations", label: "Organizations" }} />
      <OrgForm action={saveOrganization.bind(null, null)} isNew />
    </>
  );
}
