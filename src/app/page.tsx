import { redirect } from "next/navigation";
import { ArrowRight, Building2, Smartphone } from "lucide-react";
import { AppLogo } from "@/components/admin-shell";
import { CommunityScene } from "@/components/auth-layout";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";
import { LinkButton } from "@/components/ui";

async function goToOrg(fd: FormData) {
  "use server";
  const slug = String(fd.get("slug") ?? "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  const area = fd.get("area") === "app" ? "app" : "admin";
  if (slug) redirect(`/o/${slug}/${area}/login`);
}

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-950 via-navy-900 to-brand-700 text-white">
      <div className="mx-auto flex max-w-5xl flex-col px-6 py-10">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AppLogo className="h-11 w-11" />
            <div>
              <p className="text-xl font-extrabold">{APP_NAME}</p>
              <p className="text-xs text-blue-200">{APP_TAGLINE}</p>
            </div>
          </div>
          <LinkButton href="/admin/login" variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20">
            SaaS Admin
          </LinkButton>
        </header>
        <main className="mt-16 grid items-center gap-10 md:grid-cols-2">
          <div>
            <h1 className="text-4xl font-extrabold leading-tight sm:text-5xl">Stronger together.</h1>
            <p className="mt-4 max-w-md text-blue-100">
              One place for clubs, associations and community groups to manage members, notices, finances, meetings, committees and events.
            </p>
          </div>
          <form action={goToOrg} className="rounded-3xl bg-white p-6 text-ink shadow-2xl">
            <p className="text-lg font-bold">Go to your organization</p>
            <p className="mb-4 text-sm text-muted">Enter your organization&apos;s short name (URL slug).</p>
            <div className="flex items-center rounded-xl border border-line bg-slate-50 text-sm focus-within:border-brand-500">
              <span className="pl-3.5 text-muted">/o/</span>
              <input name="slug" required placeholder="demo" className="h-11 w-full bg-transparent px-1 focus:outline-none" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button name="area" value="admin" className="flex items-center justify-center gap-2 rounded-xl bg-navy-900 py-3 text-sm font-semibold text-white hover:bg-navy-800">
                <Building2 className="h-4 w-4" /> Admin Portal
              </button>
              <button name="area" value="app" className="flex items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 text-sm font-semibold text-white hover:bg-brand-700">
                <Smartphone className="h-4 w-4" /> Member App
              </button>
            </div>
            <p className="mt-4 flex items-center gap-1 text-xs text-muted">
              Demo organization: <b>demo</b> <ArrowRight className="h-3 w-3" />
            </p>
          </form>
        </main>
        <CommunityScene className="mt-16 w-full text-sky-300" />
      </div>
    </div>
  );
}
