import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { KeyRound, Lock } from "lucide-react";
import { AuthSplit } from "@/components/auth-layout";
import { ChangePasswordPublicForm, CredentialLoginForm } from "@/components/auth-ui";
import { BrandMark } from "@/components/admin-shell";
import { Notice } from "@/components/ui";
import { getOrgBySlug, getOrgSession } from "@/lib/auth/session";
import { fileUrl } from "@/lib/storage";
import { changeOrgPasswordPublic, orgLogin } from "@/server/auth";

export const metadata = { title: "Organization Admin Login" };

export default async function OrgLoginPage({ params, searchParams }: PageProps<"/o/[slug]/admin/login">) {
  const { slug } = await params;
  const q = await searchParams;
  const org = await getOrgBySlug(slug);
  if (!org) notFound();
  const s = await getOrgSession();
  if (s?.slug === slug && !q.blocked && !q.reauth) redirect(`/o/${slug}/admin/dashboard`);
  const mode = q.mode === "password" ? "password" : q.mode === "forgot" ? "forgot" : "login";

  return (
    <AuthSplit
      badge="Organization Admin"
      heading="Manage your organization efficiently"
      text="A simple and powerful platform to run your club or community with ease."
      right={
        <div>
          <div className="mb-6 flex flex-col items-center text-center">
            <div
              className={
                org.logoFileId
                  ? "flex h-24 w-24 items-center justify-center rounded-3xl bg-white p-1.5 shadow-lg shadow-brand-900/10 ring-1 ring-brand-100"
                  : "flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-50 to-violet-50 shadow-inner ring-1 ring-brand-100"
              }>
              <BrandMark logo={fileUrl(org.logoFileId)} fill />
            </div>
            <h2 className="mt-3 text-xl font-extrabold tracking-tight text-navy-900">{org.name}</h2>
            <span className="mt-2 rounded-full bg-brand-50 px-4 py-1 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-100">Organization Admin</span>
          </div>
          {q.blocked && (
            <div className="mb-4">
              <Notice tone="red">This organization&apos;s subscription is inactive or has expired. Please contact the platform administrator.</Notice>
            </div>
          )}
          {mode === "login" && (
            <CredentialLoginForm
              action={orgLogin.bind(null, slug)}
              remember
              extra={
                <div className="flex justify-center gap-6 pt-1 text-sm font-medium text-navy-900">
                  <Link href="?mode=password" className="flex items-center gap-1.5 hover:underline">
                    <KeyRound className="h-4 w-4" /> Change Password
                  </Link>
                  <Link href="?mode=forgot" className="flex items-center gap-1.5 hover:underline">
                    <Lock className="h-4 w-4" /> Forgot Password?
                  </Link>
                </div>
              }
            />
          )}
          {mode === "password" && (
            <>
              <ChangePasswordPublicForm action={changeOrgPasswordPublic.bind(null, slug)} />
              <Link href="?" className="mt-4 block text-center text-sm font-semibold text-brand-600 hover:underline">
                ← Back to sign in
              </Link>
            </>
          )}
          {mode === "forgot" && (
            <div className="space-y-4">
              <Notice>
                For security, admin passwords are reset by your organization&apos;s main administrator (Settings → Admin Users) or by the platform administrator. Please contact them to receive a temporary password.
              </Notice>
              <Link href="?" className="block text-center text-sm font-semibold text-brand-600 hover:underline">
                ← Back to sign in
              </Link>
            </div>
          )}
        </div>
      }
    />
  );
}
