import { redirect } from "next/navigation";
import { requireOrgAdmin } from "@/lib/auth/session";
import { FinanceHeader } from "./finance-tabs";

export default async function FinanceLayout({ children, params }: LayoutProps<"/o/[slug]/admin/finance">) {
  const { slug } = await params;
  // Finance holds income & expense (finance) and bank reconciliation (bank); either one opens it
  const { can } = await requireOrgAdmin(slug);
  if (!can("finance:view") && !can("bank:view")) redirect(`/o/${slug}/admin/dashboard?denied=finance`);
  return (
    <>
      <FinanceHeader base={`/o/${slug}/admin/finance`} records={can("finance:view")} />
      {children}
    </>
  );
}
