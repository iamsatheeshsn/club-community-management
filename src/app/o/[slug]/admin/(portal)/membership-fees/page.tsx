import { redirect } from "next/navigation";
import { sp } from "@/components/list-tools";

/** Membership Fees is now part of Members (the amount is under Settings › Membership Fee): old links keep working. */
export default async function FeesMoved({ params, searchParams }: PageProps<"/o/[slug]/admin/membership-fees">) {
  const { slug } = await params;
  const q = await searchParams;
  const to = new URLSearchParams();
  const status = sp(q, "status");
  if (sp(q, "tab") === "contributions") {
    to.set("tab", "contributions");
    if (status) to.set("status", status);
  } else if (status === "PAID" || status === "UNPAID") to.set("fee", status);
  if (sp(q, "plan")) to.set("plan", sp(q, "plan")!);
  redirect(`/o/${slug}/admin/members${to.size ? `?${to}` : ""}`);
}
