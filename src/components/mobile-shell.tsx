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
    <div className="min-h-dvh bg-slate-100">
      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col bg-page shadow-xl">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line/60 bg-white/95 px-4 py-3 backdrop-blur">
          <BrandMark logo={logo} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold text-navy-900">{orgName}</div>
            <div className="text-[11px] font-medium text-muted">Member App</div>
          </div>
          <Link href={`${base}/notices`} className="relative rounded-full p-2 text-navy-900 hover:bg-slate-100" aria-label="Notices">
            <Bell className="h-5 w-5" />
            {unread > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{unread}</span>}
          </Link>
        </header>
        <main className="flex-1 px-4 pb-28 pt-4">{children}</main>
        <nav className="fixed bottom-0 left-1/2 z-30 grid w-full max-w-md -translate-x-1/2 grid-cols-4 border-t border-line bg-white px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2">
          {tabs.map((t) => {
            const active = t.exact ? path === t.href : path.startsWith(t.href);
            return (
              <Link key={t.href} href={t.href} className={cn("flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold", active ? "text-brand-600" : "text-muted")}>
                <span className={cn("flex h-8 w-12 items-center justify-center rounded-full transition", active && "bg-brand-50")}>
                  <t.icon className="h-5 w-5" />
                </span>
                {t.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

export function MobileTitle({ title, back, right }: { title: string; back?: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      {back && (
        <Link href={back} className="-ml-2 rounded-full p-1.5 text-navy-900 hover:bg-white" aria-label="Back">
          <ChevronLeft className="h-5 w-5" />
        </Link>
      )}
      <h1 className="flex-1 text-lg font-bold text-navy-900">{title}</h1>
      {right}
    </div>
  );
}
