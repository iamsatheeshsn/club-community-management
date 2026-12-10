import { notFound } from "next/navigation";
import { TxnEditPage } from "../../../txn-pages";

export const metadata = { title: "Edit Expense" };

export default async function Page({ params }: PageProps<"/o/[slug]/admin/finance/expense/[id]/edit">) {
  const { slug, id } = await params;
  if (!Number(id)) notFound();
  return <TxnEditPage slug={slug} type="EXPENSE" id={Number(id)} />;
}
