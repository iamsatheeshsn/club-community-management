import { redirect } from "next/navigation";

export default async function OrgAdminHome({ params }: PageProps<"/o/[slug]/admin">) {
  const { slug } = await params;
  redirect(`/o/${slug}/admin/dashboard`);
}
