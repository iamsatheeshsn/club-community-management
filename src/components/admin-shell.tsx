"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Bell, ChevronDown, ChevronRight, LogOut, Menu, Search, X } from "lucide-react";
import { ICONS, type IconName } from "./icons";
import { Avatar } from "./ui";
import { cn } from "@/lib/format";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";

export type NavItem = { href: string; label: string; icon: IconName; exact?: boolean };

export function AdminShell({
  nav,
  brand,
  user,
  orgChip,
  logout,
  searchAction,
  notifications = 0,
  children,
}: {
  nav: NavItem[];
  brand: { logo?: string | null; name: string; sub?: string };
  user: { name: string; role: string; href?: string };
  orgChip?: { logo?: string | null; name: string };
  logout: () => Promise<void>;
  searchAction?: string;
  notifications?: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const isActive = (n: NavItem) => (n.exact ? pathname === n.href : pathname === n.href || pathname.startsWith(n.href + "/"));

  const sidebar = (
    <div className="flex h-full flex-col bg-gradient-to-b from-navy-900 via-navy-900 to-navy-950 text-white">
      <div className="flex items-center gap-3 px-6 pb-6 pt-7">
        <BrandMark logo={brand.logo} />
        <div className="min-w-0">
          <p className="truncate text-lg font-extrabold leading-tight tracking-tight">{brand.name}</p>
          <p className="truncate text-[11px] text-blue-200/80">{brand.sub ?? APP_TAGLINE}</p>
        </div>
      </div>
      <nav className="thin-scroll flex-1 space-y-1 overflow-y-auto px-4">
        {nav.map((n) => {
          const Icon = ICONS[n.icon];
          const active = isActive(n);
          return (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => setOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-xl px-4 py-2.5 text-[15px] font-medium transition",
                active ? "bg-brand-600 text-white shadow-lg shadow-brand-900/40" : "text-blue-100/85 hover:bg-white/8 hover:text-white",
              )}
            >
              <Icon className="h-5 w-5 shrink-0" />
              {n.label}
            </Link>
          );
        })}
      </nav>
      <div className="space-y-3 p-4">
        <Link href={user.href ?? "#"} className="flex items-center gap-3 rounded-2xl bg-white/8 p-3 hover:bg-white/12">
          <Avatar name={user.name} size={40} className="ring-white/20" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-xs text-blue-200/80">{user.role}</p>
          </div>
          <ChevronRight className="h-4 w-4 text-blue-200/70" />
        </Link>
        <form action={logout}>
          <button className="flex items-center gap-2 px-3 text-sm text-blue-100/85 hover:text-white">
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>
      {open && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64">{sidebar}</div>
          <button className="absolute left-66 top-4 rounded-full bg-white p-2" onClick={() => setOpen(false)} aria-label="Close menu">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line/70 bg-white/90 px-4 backdrop-blur sm:px-6">
          <button className="rounded-lg p-2 text-ink hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <Menu className="hidden h-5 w-5 text-ink lg:block" />
          {orgChip && (
            <div className="hidden items-center gap-2 rounded-xl border border-line bg-white px-3 py-1.5 shadow-sm sm:flex">
              <BrandMark logo={orgChip.logo} small />
              <span className="max-w-[180px] truncate text-sm font-semibold">{orgChip.name}</span>
              <ChevronDown className="h-4 w-4 text-muted" />
            </div>
          )}
          {searchAction && (
            <form
              className="mx-auto hidden w-full max-w-md md:block"
              onSubmit={(e) => {
                e.preventDefault();
                const q = new FormData(e.currentTarget).get("q");
                router.push(`${searchAction}?q=${encodeURIComponent(String(q ?? ""))}`);
              }}
            >
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input name="q" placeholder="Search members…" className="h-10 w-full rounded-full border border-line bg-slate-50 pl-10 pr-4 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100" />
              </div>
            </form>
          )}
          <div className="ml-auto flex items-center gap-3">
            <span className="relative rounded-full p-2 text-ink">
              <Bell className="h-5 w-5" />
              {notifications > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {notifications > 9 ? "9+" : notifications}
                </span>
              )}
            </span>
            <Avatar name={user.name} size={36} />
          </div>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

export function BrandMark({ logo, small }: { logo?: string | null; small?: boolean }) {
  const size = small ? "h-6 w-6" : "h-11 w-11";
  if (logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logo} alt="" className={cn(size, "shrink-0 rounded-lg bg-white object-contain p-0.5")} />;
  }
  return <AppLogo className={size} />;
}

export function AppLogo({ className }: { className?: string }) {
  // Original "people" mark (three figures) in brand colours.
  return (
    <svg viewBox="0 0 48 48" className={cn("shrink-0", className)} aria-label={APP_NAME}>
      <circle cx="14" cy="14" r="6" fill="#f59e0b" />
      <circle cx="34" cy="14" r="6" fill="#10b981" />
      <circle cx="24" cy="10" r="7" fill="#3b82f6" />
      <path d="M4 38c0-7 5-12 10-12s8 3 9 7" fill="#f97316" />
      <path d="M44 38c0-7-5-12-10-12s-8 3-9 7" fill="#22c55e" />
      <path d="M12 42c0-9 5-16 12-16s12 7 12 16z" fill="#6366f1" />
    </svg>
  );
}
