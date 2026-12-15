import { redirect } from "next/navigation";

// The "More" menu was folded into the Home tiles (links) and My Profile (settings, logout).
// Kept as a redirect so old links and installed-app shortcuts still land somewhere useful.
export default async function More({ params }: PageProps<"/o/[slug]/app/more">) {
  const { slug } = await params;
  redirect(`/o/${slug}/app`);
}
