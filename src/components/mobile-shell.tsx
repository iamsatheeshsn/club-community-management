"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Bell, CalendarDays, ChevronLeft, Home, Megaphone, User } from "lucide-react";
import { BrandMark } from "@/components/admin-shell";
import { cn } from "@/lib/format";

export function MobileShell({ base, orgName, logo, unread, children }: { base: string; orgName: string; logo: string | null; unread: number; children: ReactNode }) {
  const path = usePathname();
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  const tabs = [
    { href: base, label: "Home", icon: Home, exact: true },
    { href: `${base}/events`, label: "Events", icon: CalendarDays },
    { href: `${base}/notices`, label: "Notices", icon: Megaphone },
    { href: `${base}/profile`, label: "Profile", icon: User },
  ];
  return (
    <div className="min-h-dvh bg-gradient-to-b from-slate-200 to-slate-100">
      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col overflow-hidden bg-page shadow-2xl">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand-100/80 via-indigo-50/60 to-transparent" />
        <span className="glow-orb -right-16 top-10 h-48 w-48 bg-violet-300/30" />
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/60 bg-white/75 px-4 py-3 backdrop-blur-xl">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white shadow-md shadow-brand-900/10 ring-1 ring-line">
            <span className="flex scale-[0.78]"><BrandMark logo={logo} /></span>
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-extrabold tracking-tight text-navy-900">{orgName}</div>
            <div className="text-[11px] font-semibold text-brand-600">Member App</div>
          </div>
          <Link href={`${base}/notices`} className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-navy-900 shadow-sm ring-1 ring-line transition active:scale-95" aria-label="Notices">
            <Bell className="h-5 w-5" />
            {unread > 0 && <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-pink-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">{unread}</span>}
          </Link>
        </header>
        <main key={path} className="relative flex-1 animate-rise px-4 pb-32 pt-4">{children}</main>
        <nav className="fixed bottom-0 left-1/2 z-30 w-full max-w-md -translate-x-1/2 px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
          <div className="grid grid-cols-4 rounded-[26px] bg-white/90 p-1.5 shadow-[0_12px_40px_-8px_rgba(15,27,61,0.28)] ring-1 ring-line/70 backdrop-blur-xl">
            {tabs.map((t) => {
              const active = t.exact ? path === t.href : path.startsWith(t.href);
              return (
                <Link key={t.href} href={t.href} className={cn("flex flex-col items-center gap-0.5 rounded-[20px] py-1.5 text-[11px] font-semibold transition active:scale-95", active ? "text-brand-700" : "text-slate-500")}>
                  <span className={cn("flex h-8 w-12 items-center justify-center rounded-full transition", active ? "bg-gradient-to-br from-brand-500 to-violet-500 text-white shadow-md shadow-brand-500/30" : "")}>
                    <t.icon className="h-[19px] w-[19px]" />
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

export function MobileTitle({ title, back, right }: { title: string; back?: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2.5">
      {back && (
        <Link href={back} className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-navy-900 shadow-sm ring-1 ring-line transition active:scale-95" aria-label="Back">
          <ChevronLeft className="h-5 w-5" />
        </Link>
      )}
      <h1 className="flex-1 text-xl font-extrabold tracking-tight text-navy-900">{title}</h1>
      {right}
    </div>
  );
}
