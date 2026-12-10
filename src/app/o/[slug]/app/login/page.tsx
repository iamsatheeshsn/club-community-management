import { notFound, redirect } from "next/navigation";
import { BrandMark } from "@/components/admin-shell";
import { MemberLoginForm } from "@/components/auth-ui";
import { Notice } from "@/components/ui";
import { getMemberSession, getOrgBySlug } from "@/lib/auth/session";
import { fileUrl } from "@/lib/storage";
import { memberLogin } from "@/server/auth";

export const metadata = { title: "Member Login" };

export default async function MemberLoginPage({ params, searchParams }: PageProps<"/o/[slug]/app/login">) {
  const { slug } = await params;
  const q = await searchParams;
  const org = await getOrgBySlug(slug);
  if (!org) notFound();
  const s = await getMemberSession();
  if (s?.slug === slug && !q.blocked) redirect(`/o/${slug}/app`);
  return (
    <div className="min-h-dvh bg-slate-100">
      <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-white shadow-xl">
        <div className="relative overflow-hidden rounded-b-[2.5rem] bg-gradient-to-br from-navy-900 via-brand-700 to-sky-500 px-6 pb-16 pt-14 text-center text-white">
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
          <div className="absolute -bottom-12 -left-8 h-36 w-36 rounded-full bg-white/10" />
          <div className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-3xl bg-white p-3 shadow-lg">
            <BrandMark logo={fileUrl(org.logoFileId)} />
          </div>
          <h1 className="relative mt-5 text-2xl font-extrabold">{org.name}</h1>
          <p className="relative mt-1 text-sm text-blue-100">{org.tagline || "Connect • Manage • Grow"}</p>
        </div>
        <div className="relative z-10 -mt-8 flex-1 px-6">
          <div className="rounded-3xl bg-white p-6 shadow-[0_10px_40px_rgba(15,27,61,0.12)]">
            <h2 className="text-xl font-bold text-navy-900">Welcome back!</h2>
            <p className="mb-5 mt-1 text-sm text-muted">Login with your registered mobile number and PIN.</p>
            {q.blocked && (
              <div className="mb-4">
                <Notice tone="red">This organization&apos;s subscription is inactive. Please contact your organization admin.</Notice>
              </div>
            )}
            <MemberLoginForm action={memberLogin.bind(null, slug)} />
            <p className="mt-5 text-center text-xs text-muted">Forgot your PIN? Ask your organization admin to reset it.</p>
          </div>
        </div>
        <p className="py-6 text-center text-xs text-muted">Powered by CommunityOS</p>
      </div>
    </div>
  );
}
