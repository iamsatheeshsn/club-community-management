import { notFound, redirect } from "next/navigation";
import { BrandMark } from "@/components/admin-shell";
import { MemberLoginForm } from "@/components/auth-ui";
import { InstallAppButton } from "@/components/install-app";
import { homeIconUrl } from "@/lib/club-icon";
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
  if (s?.slug === slug && !q.blocked && !q.reauth) redirect(`/o/${slug}/app`);
  return (
    <div className="min-h-dvh bg-slate-100">
      <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-white shadow-xl">
        <div className="relative overflow-hidden rounded-b-[2.5rem] bg-gradient-to-br from-navy-950 via-brand-700 to-sky-500 px-6 pb-16 pt-14 text-center text-white">
          <div className="bg-dots-white absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
          <span className="glow-orb -right-10 -top-10 h-44 w-44 bg-sky-300/40" />
          <span className="glow-orb -bottom-12 -left-8 h-40 w-40 bg-violet-500/40" />
          <div className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-3xl bg-white p-3 shadow-2xl shadow-navy-950/40 ring-4 ring-white/30">
            <BrandMark logo={fileUrl(org.logoFileId)} fill />
          </div>
          <h1 className="relative mt-5 text-2xl font-extrabold">{org.name}</h1>
          <p className="relative mt-1 text-sm text-blue-100">{org.tagline || "Connect • Manage • Grow"}</p>
          <InstallAppButton appName={org.name} icon={homeIconUrl(org, "192.png")} />
        </div>
        <div className="relative z-10 -mt-8 flex-1 px-6">
          <div className="animate-rise rounded-3xl bg-white p-6 shadow-[0_18px_50px_-12px_rgba(15,27,61,0.25)] ring-1 ring-line/60">
            <h2 className="text-xl font-extrabold tracking-tight text-navy-900">Welcome back!</h2>
            <p className="mb-5 mt-1 text-sm text-muted">Login with your registered mobile number and password.</p>
            {q.blocked && (
              <div className="mb-4">
                <Notice tone="red">This organization&apos;s subscription is inactive. Please contact your organization admin.</Notice>
              </div>
            )}
            <MemberLoginForm action={memberLogin.bind(null, slug)} />
            <p className="mt-5 text-center text-xs text-muted">Forgot your password? Ask your organization admin to reset it.</p>
          </div>
        </div>
        <p className="py-6 text-center text-xs text-muted">Powered by CommunityOS</p>
      </div>
    </div>
  );
}
