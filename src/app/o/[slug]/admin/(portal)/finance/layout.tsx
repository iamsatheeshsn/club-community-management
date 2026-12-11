import { FinanceHeader } from "./finance-tabs";

export default async function FinanceLayout({ children, params }: LayoutProps<"/o/[slug]/admin/finance">) {
  const { slug } = await params;
  return (
    <>
      <FinanceHeader base={`/o/${slug}/admin/finance`} />
      {children}
    </>
  );
}
