import { notFound } from "next/navigation";
import { TxnEditPage } from "../../../txn-pages";

export const metadata = { title: "Edit Income" };

export default async function Page({ params }: PageProps<"/o/[slug]/admin/finance/income/[id]/edit">) {
  const { slug, id } = await params;
  if (!Number(id)) notFound();
  return <TxnEditPage slug={slug} type="INCOME" id={Number(id)} />;
}
