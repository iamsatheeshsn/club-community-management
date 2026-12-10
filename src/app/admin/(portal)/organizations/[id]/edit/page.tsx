import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { dateInput } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { saveOrganization } from "@/server/super";
import { OrgForm } from "../../org-form";

export const metadata = { title: "Edit Organization" };

export default async function EditOrgPage({ params }: PageProps<"/admin/organizations/[id]/edit">) {
  const { id } = await params;
  const org = await db.organization.findUnique({ where: { id: Number(id) || 0 } });
  if (!org) notFound();
  return (
    <>
      <PageHeader title="Edit Organization" subtitle={org.name} back={{ href: `/admin/organizations/${org.id}`, label: org.name }} />
      <OrgForm
        action={saveOrganization.bind(null, org.id)}
        isNew={false}
        values={{
          name: org.name,
          slug: org.slug,
          regNo: org.regNo ?? "",
          monthlyAmount: org.monthlyAmount.toString(),
          startDate: dateInput(org.startDate),
          endDate: dateInput(org.endDate),
          upiId: org.upiId ?? "",
          logo: fileUrl(org.logoFileId),
        }}
      />
    </>
  );
}
