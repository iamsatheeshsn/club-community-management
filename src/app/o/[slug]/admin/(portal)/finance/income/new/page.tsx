import { TxnEditPage } from "../../txn-pages";

export const metadata = { title: "Add Income" };

export default async function Page({ params }: PageProps<"/o/[slug]/admin/finance/income/new">) {
  const { slug } = await params;
  return <TxnEditPage slug={slug} type="INCOME" />;
}
