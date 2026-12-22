import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarDays,
  IndianRupee,
  Megaphone,
  QrCode,
  ShieldCheck,
  Smartphone,
  UsersRound,
} from "lucide-react";
import { AppLogo } from "@/components/admin-shell";
import { CommunityScene } from "@/components/auth-layout";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";

async function goToOrg(fd: FormData) {
  "use server";
  const slug = String(fd.get("slug") ?? "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  const area = fd.get("area") === "app" ? "app" : "admin";
  if (slug) redirect(`/o/${slug}/${area}/login`);
}

const FEATURES = [
  { icon: UsersRound, title: "Members & committees", text: "Complete member profiles, categories, committees with tenures and designations.", cls: "from-violet-500 to-indigo-500" },
  { icon: IndianRupee, title: "Fees & finance", text: "Membership fees, contributions, income and expenses with a live running ledger.", cls: "from-emerald-400 to-teal-600" },
  { icon: Megaphone, title: "Notices", text: "Rich-text notices with attachments, priorities and audience targeting.", cls: "from-amber-400 to-orange-500" },
  { icon: CalendarDays, title: "Meetings & minutes", text: "Agendas, RSVP tracking, minutes, resolutions and attendance in one place.", cls: "from-sky-400 to-blue-600" },
  { icon: QrCode, title: "Events & UPI", text: "Registrations with GPay/UPI references that your treasurer verifies.", cls: "from-rose-400 to-pink-600" },
  { icon: Smartphone, title: "Member app", text: "An installable app with a QR member card, events, notices and payments.", cls: "from-slate-600 to-slate-800" },
];

// The demo links lead to the seeded "demo" club: shown on the demo deployment (DEMO_MODE) and in local development,
// hidden on a live install, which has no demo club.
const SHOW_DEMO = process.env.DEMO_MODE === "1" || process.env.NODE_ENV !== "production";

const AREAS = [
  { icon: ShieldCheck, title: "Platform admin", text: "Onboard organizations, manage subscriptions and revenue.", href: "/admin/login", cta: "SaaS Admin" },
  { icon: Building2, title: "Organization admin", text: "Treasurer, secretary and viewer roles with the right access.", href: SHOW_DEMO ? "/o/demo/admin/login" : null, cta: "Admin demo" },
  { icon: BadgeCheck, title: "Member app", text: "Mobile-first PWA that members sign in to with their PIN.", href: SHOW_DEMO ? "/o/demo/app/login" : null, cta: "Member demo" },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-page">
      {/* hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-950 via-navy-900 to-brand-700 text-white">
        <div className="bg-grid-white absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_75%)]" />
        <span className="glow-orb -left-20 top-20 h-80 w-80 bg-sky-500/25" />
        <span className="glow-orb right-0 top-0 h-96 w-96 bg-violet-600/30" />
        <div className="relative mx-auto max-w-6xl px-6 pb-0 pt-8">
          <header className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur">
                <AppLogo className="h-9 w-9" />
              </span>
              <div>
                <p className="text-xl font-extrabold tracking-tight">{APP_NAME}</p>
                <p className="text-xs text-blue-200">{APP_TAGLINE}</p>
              </div>
            </div>
            <nav className="flex items-center gap-2 text-sm font-semibold">
              <a href="#features" className="hidden rounded-full px-4 py-2 text-blue-100 transition hover:bg-white/10 hover:text-white sm:block">
                Features
              </a>
              <Link href="/admin/login" className="rounded-full bg-white/10 px-4 py-2 ring-1 ring-inset ring-white/25 backdrop-blur transition hover:bg-white/20">
                SaaS Admin
              </Link>
            </nav>
          </header>

          <div className="mt-14 grid items-center gap-12 pb-6 md:grid-cols-[1.15fr_1fr]">
            <div className="animate-rise">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ring-1 ring-inset ring-white/20">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" /> Club & community management
              </span>
              <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl">
                Stronger
                <br />
                <span className="bg-gradient-to-r from-sky-300 via-blue-200 to-violet-300 bg-clip-text text-transparent">together.</span>
              </h1>
              <p className="mt-5 max-w-lg text-lg text-blue-100/90">
                One place for clubs, associations and community groups to manage members, notices, finances, meetings, committees and events.
              </p>
              {SHOW_DEMO && (
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/o/demo/admin/login" className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-navy-900 shadow-xl shadow-navy-950/30 transition hover:-translate-y-0.5">
                  Try the admin demo <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/o/demo/app/login" className="inline-flex items-center gap-2 rounded-full bg-white/10 px-6 py-3 text-sm font-bold ring-1 ring-inset ring-white/25 backdrop-blur transition hover:bg-white/20">
                  <Smartphone className="h-4 w-4" /> Member app
                </Link>
              </div>
              )}
            </div>

            <form action={goToOrg} className="relative animate-rise rounded-[28px] bg-white/95 p-7 text-ink shadow-2xl shadow-navy-950/40 ring-1 ring-white/60 backdrop-blur">
              <span className="absolute inset-x-8 -top-px h-px bg-gradient-to-r from-transparent via-brand-400 to-transparent" />
              <p className="text-lg font-extrabold tracking-tight">Go to your organization</p>
              <p className="mb-5 mt-1 text-sm text-muted">Enter your organization&apos;s short name (URL slug).</p>
              <div className="flex items-center rounded-xl border border-line bg-slate-50 text-sm shadow-inner transition focus-within:border-brand-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-brand-100">
                <span className="pl-4 font-semibold text-muted">/o/</span>
                <input name="slug" required placeholder={SHOW_DEMO ? "demo" : "your-club"} className="h-12 w-full bg-transparent px-1 focus:outline-none" />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <button name="area" value="admin" className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-navy-800 to-navy-950 py-3 text-sm font-semibold text-white shadow-lg shadow-navy-900/30 transition hover:-translate-y-px">
                  <Building2 className="h-4 w-4" /> Admin Portal
                </button>
                <button name="area" value="app" className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-brand-500 to-brand-700 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-600/30 transition hover:-translate-y-px">
                  <Smartphone className="h-4 w-4" /> Member App
                </button>
              </div>
              {SHOW_DEMO && (
                <p className="mt-5 flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-xs text-brand-800">
                  Demo organization: <b>demo</b> <ArrowRight className="h-3 w-3" />
                </p>
              )}
            </form>
          </div>
        </div>
        <CommunityScene className="relative mx-auto -mb-1 mt-4 block w-full max-w-xl text-sky-300" />
      </section>

      {/* features */}
      <section id="features" className="mx-auto max-w-6xl px-6 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-bold uppercase tracking-widest text-brand-600">Everything your committee needs</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Run your community without the spreadsheets</h2>
          <p className="mt-3 text-muted">Each organization gets its own secure space, branded with its logo, with data kept separate from everyone else.</p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="group rounded-3xl border border-line/70 bg-white p-6 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-lift">
              <span className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg transition duration-300 group-hover:scale-110 ${f.cls}`}>
                <f.icon className="h-6 w-6" />
              </span>
              <h3 className="mt-5 text-lg font-bold tracking-tight text-ink">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* areas */}
      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-navy-950 via-navy-800 to-brand-700 p-8 text-white sm:p-12">
          <div className="bg-dots-white absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
          <span className="glow-orb -right-16 -top-16 h-72 w-72 bg-violet-500/30" />
          <h2 className="relative text-2xl font-extrabold tracking-tight sm:text-3xl">Three apps, one platform</h2>
          <div className="relative mt-8 grid gap-4 md:grid-cols-3">
            {AREAS.map((a) => {
              const body = (
                <>
                  <a.icon className="h-6 w-6 text-sky-300" />
                  <p className="mt-3 font-bold">{a.title}</p>
                  <p className="mt-1 text-sm text-blue-100/80">{a.text}</p>
                  {a.href && (
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-sky-200 group-hover:gap-2">
                      {a.cta} <ArrowRight className="h-4 w-4 transition-all" />
                    </span>
                  )}
                </>
              );
              const cls = "group rounded-2xl bg-white/[0.07] p-5 ring-1 ring-inset ring-white/15 backdrop-blur";
              return a.href ? (
                <Link key={a.title} href={a.href} className={`${cls} transition hover:bg-white/[0.12]`}>
                  {body}
                </Link>
              ) : (
                <div key={a.title} className={cls}>
                  {body}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <footer className="border-t border-line bg-white/60 py-8 text-center text-sm text-muted backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-center gap-2 px-6">
          <AppLogo className="h-6 w-6" /> {APP_NAME} · {APP_TAGLINE}
        </div>
      </footer>
    </div>
  );
}
