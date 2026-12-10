import { TxnListPage } from "../txn-pages";

export const metadata = { title: "Expense" };

export default async function Page({ params, searchParams }: PageProps<"/o/[slug]/admin/finance/expense">) {
  const { slug } = await params;
  return <TxnListPage slug={slug} type="EXPENSE" q={await searchParams} />;
}
