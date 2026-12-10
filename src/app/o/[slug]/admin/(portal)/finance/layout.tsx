import { FinanceTabs } from "./finance-tabs";

export default async function FinanceLayout({ children, params }: LayoutProps<"/o/[slug]/admin/finance">) {
  const { slug } = await params;
  return (
    <>
      <div className="mb-2">
        <h1 className="text-2xl font-bold tracking-tight">Finance Management</h1>
        <p className="mt-1 text-sm text-muted">Financial ledger, income and expense records.</p>
      </div>
      <div className="mt-4">
        <FinanceTabs base={`/o/${slug}/admin/finance`} />
      </div>
      {children}
    </>
  );
}
