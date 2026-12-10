import { TxnEditPage } from "../../txn-pages";

export const metadata = { title: "Add Expense" };

export default async function Page({ params }: PageProps<"/o/[slug]/admin/finance/expense/new">) {
  const { slug } = await params;
  return <TxnEditPage slug={slug} type="EXPENSE" />;
}
