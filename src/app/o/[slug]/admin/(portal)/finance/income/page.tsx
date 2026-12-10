import { TxnListPage } from "../txn-pages";

export const metadata = { title: "Income" };

export default async function Page({ params, searchParams }: PageProps<"/o/[slug]/admin/finance/income">) {
  const { slug } = await params;
  return <TxnListPage slug={slug} type="INCOME" q={await searchParams} />;
}
