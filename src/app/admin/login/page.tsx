import { redirect } from "next/navigation";
import { Cloud } from "lucide-react";
import { AuthSplit } from "@/components/auth-layout";
import { CredentialLoginForm } from "@/components/auth-ui";
import { getSuperSession } from "@/lib/auth/session";
import { superLogin } from "@/server/auth";

export const metadata = { title: "SaaS Admin Login" };

export default async function SuperLoginPage() {
  if (await getSuperSession()) redirect("/admin/organizations");
  return (
    <AuthSplit
      heading="Manage your platform with ease"
      text="Onboard organizations, manage subscription periods and record monthly payments from one place."
      right={
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-4 py-1.5 text-sm font-semibold text-navy-900">
            <Cloud className="h-4 w-4" /> SaaS Admin Login
          </span>
          <h2 className="mt-6 text-2xl font-extrabold text-navy-900">Sign In to Your Account</h2>
          <p className="mb-6 mt-1 text-sm text-muted">Access and manage your organizations</p>
          <CredentialLoginForm action={superLogin} />
          <p className="mt-6 text-center text-xs text-muted">Forgot your password? Reset it from the server using the seed or database tools.</p>
        </div>
      }
    />
  );
}
