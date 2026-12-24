"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { CalendarDays, ChevronLeft, Home, Megaphone, User } from "lucide-react";
import { BrandMark } from "@/components/admin-shell";
import { cn } from "@/lib/format";
import { NotificationBell } from "@/components/notification-bell";
import { useLive } from "@/components/new-content";

export function MobileShell({ base, orgName, logo, notifyScope, children }: { base: string; orgName: string; logo: string | null; notifyScope: string; children: ReactNode }) {
  const path = usePathname();
  const live = useLive();
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  const tabs = [
    { href: base, label: "Home", icon: Home, exact: true },
    { href: `${base}/events`, label: "Events", icon: CalendarDays },
    { href: `${base}/notices`, label: "Notices", icon: Megaphone },
    { href: `${base}/profile`, label: "Profile", icon: User },
  ];
  return (
    <div className="theme-pwa isolate min-h-dvh bg-gradient-to-br from-indigo-100 via-slate-100 to-violet-100">
      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col shadow-2xl shadow-indigo-900/10">
        <div aria-hidden className="portal-bg portal-bg-pwa bg-pwa" />
        <header className="sticky top-0 z-30 flex items-center gap-2.5 border-b border-white/60 bg-white/70 px-4 py-2.5 backdrop-blur-xl">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white shadow-md shadow-brand-900/10 ring-1 ring-line">
            <span className="flex scale-[0.66]"><BrandMark logo={logo} /></span>
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-extrabold tracking-tight text-navy-900">{orgName}</div>
            <div className="text-[10px] font-semibold text-brand-600">Member App</div>
          </div>
          <NotificationBell items={live?.notifications ?? []} onRead={live?.markRead} scope={notifyScope} variant="app" allHref={`${base}/notices`} />
        </header>
        <main key={path} className="relative flex-1 animate-rise px-3.5 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-3">{children}</main>
        {/* rounded on top, docked to the bottom edge and solid, so the page never shows below or through it */}
        <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-md rounded-t-[26px] bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_28px_-8px_rgba(15,27,61,0.28)] ring-1 ring-line/70">
          <div className="grid grid-cols-4 px-3 pb-1 pt-1.5">
            {tabs.map((t) => {
              const active = t.exact ? path === t.href : path.startsWith(t.href);
              return (
                <Link key={t.href} href={t.href} className={cn("flex flex-col items-center gap-0.5 rounded-[18px] py-1 text-[10px] font-semibold transition active:scale-95", active ? "text-brand-700" : "text-slate-500")}>
                  <span className={cn("flex h-7 w-11 items-center justify-center rounded-full transition", active ? "bg-gradient-to-br from-brand-500 to-violet-500 text-white shadow-md shadow-brand-500/30" : "")}>
                    <t.icon className="h-[17px] w-[17px]" />
                  </span>
                  {t.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

/** Compact hero band for member-app pages: back button, title, optional subtitle, right slot and extra content. */
export function MobileTitle({ title, back, right, subtitle, children }: { title: string; back?: string; right?: ReactNode; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <div className="hero-band mb-3 rounded-2xl px-3.5 py-3">
      <span className="glow-orb -right-8 -top-10 h-28 w-28 bg-white/20" />
      <div className="relative flex items-center gap-2.5">
        {back && (
          <Link href={back} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-inset ring-white/25 transition active:scale-95" aria-label="Back">
            <ChevronLeft className="h-[18px] w-[18px]" />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base font-extrabold tracking-tight">{title}</h1>
          {subtitle && <p className="truncate text-[11px] text-white/75">{subtitle}</p>}
        </div>
        {right}
      </div>
      {children && <div className="relative mt-2.5">{children}</div>}
    </div>
  );
}
