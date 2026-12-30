"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ChevronDown, LogOut, Menu, Search, X } from "lucide-react";
import { ICONS, type IconName } from "./icons";
import { Avatar } from "./ui";
import { ConfirmForm } from "./form";
import { NotificationBell } from "./notification-bell";
import { useLatest } from "./use-latest";
import type { NotificationItem } from "@/lib/notifications";
import { cn } from "@/lib/format";
import { APP_NAME, APP_TAGLINE } from "@/lib/constants";
import { thumbUrl } from "@/lib/image-rules";

export type NavItem = { href: string; label: string; icon: IconName; exact?: boolean; section?: string };

export function AdminShell({
  nav,
  brand,
  user,
  orgChip,
  logout,
  searchAction,
  notifications,
  notifyUrl,
  notifyScope = "admin",
  notifyAll,
  theme = "org",
  children,
}: {
  nav: NavItem[];
  brand: { logo?: string | null; name: string; sub?: string };
  user: { name: string; role: string; href?: string; photo?: string | null };
  orgChip?: { logo?: string | null; name: string };
  logout: () => Promise<void>;
  searchAction?: string;
  notifications: NotificationItem[];
  /** Where the bell gets its latest entries while the portal stays open. */
  notifyUrl: string;
  notifyScope?: string;
  notifyAll?: string;
  theme?: "platform" | "org";
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [alerts] = useLatest(notifyUrl, notifications, 60_000);
  const [open, setOpen] = useState(false);
  const isActive = (n: NavItem) => (n.exact ? pathname === n.href : pathname === n.href || pathname.startsWith(n.href + "/"));

  const sidebar = (
    <div className={cn("relative flex h-full flex-col overflow-hidden bg-linear-to-b text-white", theme === "platform" ? "from-[#24104f] via-[#160a36] to-[#0b0420]" : "from-navy-900 via-navy-950 to-[#050e29]")}>
      <div className="bg-grid-white pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_45%)]" />
      <span className={cn("glow-orb -left-16 top-24 h-48 w-48", theme === "platform" ? "bg-fuchsia-500/25" : "bg-brand-500/25")} />
      <span className={cn("glow-orb -right-20 bottom-28 h-56 w-56", theme === "platform" ? "bg-violet-500/30" : "bg-sky-500/20")} />
      <div className="relative flex items-center gap-3 px-4 pb-3 pt-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15 backdrop-blur">
          <BrandMark logo={brand.logo} />
        </span>
        <div className="min-w-0">
          <p className="truncate text-base font-extrabold leading-tight tracking-tight">{brand.name}</p>
          <p className="truncate text-[11px] font-medium text-blue-200/80">{brand.sub ?? APP_TAGLINE}</p>
        </div>
      </div>
      <div className="relative mx-5 mb-3 h-px bg-linear-to-r from-transparent via-white/15 to-transparent" />
      <nav className="thin-scroll relative flex-1 overflow-y-auto px-3 pb-3">
        {nav.map((n, i) => {
          const Icon = ICONS[n.icon];
          const active = isActive(n);
          const heading = n.section && n.section !== nav[i - 1]?.section ? n.section : null;
          return (
            <div key={n.href}>
              {heading && <p className={cn("mb-1 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-blue-200/50", i === 0 ? "mt-0" : "mt-3")}>{heading}</p>}
              <Link
                href={n.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "group relative mb-0.5 flex items-center gap-3 rounded-xl px-2.5 py-1.5 text-[14px] font-medium transition duration-200",
                  active
                    ? cn("bg-linear-to-r text-white shadow-lg ring-1 ring-inset ring-white/15", theme === "platform" ? "from-violet-500 to-fuchsia-600 shadow-violet-950/50" : "from-brand-500 to-brand-600 shadow-brand-900/50")
                    : "text-blue-100/80 hover:bg-white/[0.07] hover:text-white",
                )}
              >
                {active && <span className={cn("absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full", theme === "platform" ? "bg-fuchsia-300" : "bg-sky-300")} />}
                <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition", active ? "bg-white/20" : "bg-white/[0.06] group-hover:bg-white/10")}>
                  <Icon className="h-4 w-4" />
                </span>
                {n.label}
              </Link>
            </div>
          );
        })}
      </nav>
      <div className="relative p-3">
        <div className="flex items-center gap-3 rounded-2xl bg-white/[0.07] p-2.5 ring-1 ring-white/10 backdrop-blur">
          <Link href={user.href ?? "#"} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-0.5 hover:opacity-90">
            <Avatar src={user.photo} name={user.name} size={34} className="ring-white/20" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{user.name}</p>
              <p className="truncate text-xs text-blue-200/80">{user.role}</p>
            </div>
          </Link>
          <ConfirmForm action={logout} message="You will be signed out of this portal on this device." title="Log out?" confirmLabel="Log out" tone="primary">
            <button className="flex h-9 w-9 items-center justify-center rounded-xl text-blue-100/80 transition hover:bg-rose-500/20 hover:text-rose-200" title="Logout" aria-label="Logout">
              <LogOut className="h-4 w-4" />
            </button>
          </ConfirmForm>
        </div>
      </div>
    </div>
  );

  return (
    <div className={cn("isolate flex min-h-screen", theme === "platform" ? "theme-platform" : "theme-org")}>
      <div aria-hidden className={cn("portal-bg no-print", theme === "platform" ? "bg-platform" : "bg-org")} />
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-60 lg:block">{sidebar}</aside>
      {open && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-60">{sidebar}</div>
          <button className="absolute left-62 top-4 rounded-full bg-white p-2" onClick={() => setOpen(false)} aria-label="Close menu">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-60 print:pl-0!">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-white/60 bg-white/70 px-4 shadow-[0_1px_0_rgba(15,27,61,0.04)] backdrop-blur-xl sm:px-6">
          <button className="rounded-xl p-2 text-ink hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          {orgChip && (
            <div className="hidden items-center gap-2 rounded-xl border border-line bg-white/90 px-3 py-1.5 shadow-sm sm:flex">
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
                <input name="q" placeholder="Search members…" className="h-9 w-full rounded-full border border-line bg-slate-50/80 pl-10 pr-16 text-sm transition focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100" />
                <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-line bg-white px-1.5 py-0.5 text-[10px] font-semibold text-muted">Enter</kbd>
              </div>
            </form>
          )}
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <NotificationBell items={alerts} scope={notifyScope} allHref={notifyAll} />
            <Link href={user.href ?? "#"} className="flex items-center gap-2.5 rounded-xl border border-line bg-white py-1 pl-1 pr-3 shadow-sm transition hover:border-brand-200">
              <Avatar src={user.photo} name={user.name} size={28} className="ring-0" />
              <span className="hidden text-left leading-tight md:block">
                <span className="block max-w-[140px] truncate text-sm font-semibold text-ink">{user.name}</span>
                <span className="block text-[11px] text-muted">{user.role}</span>
              </span>
            </Link>
          </div>
        </header>
        <main key={pathname} className="flex-1 animate-rise px-4 py-4 sm:px-5 lg:px-6">{children}</main>
      </div>
    </div>
  );
}

/** The club's logo (or the CommunityOS mark when it has none). `fill` makes an uploaded logo fill its tile, for login pages. */
export function BrandMark({ logo, small, fill }: { logo?: string | null; small?: boolean; fill?: boolean }) {
  const size = small ? "h-6 w-6" : "h-11 w-11";
  if (logo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={thumbUrl(logo, fill ? 96 : small ? 24 : 44)} alt="" decoding="async" className={fill ? "h-full w-full rounded-[inherit] bg-white object-contain" : cn(size, "shrink-0 rounded-lg bg-white object-contain p-0.5")} />
    );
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
