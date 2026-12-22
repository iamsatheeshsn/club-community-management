"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AlertTriangle, BadgeIndianRupee, Bell, BellOff, Building2, CalendarClock, CalendarDays, CheckCheck, CreditCard, Megaphone, MessagesSquare, UserPlus, Vote, Wallet } from "lucide-react";
import type { NotificationItem } from "@/lib/notifications";
import { cn } from "@/lib/format";
import { CountBadge } from "./count-badge";

const ICON = { payment: CreditCard, fees: Wallet, meeting: CalendarClock, event: CalendarDays, member: UserPlus, notice: Megaphone, alert: AlertTriangle, org: Building2, subscription: BadgeIndianRupee, poll: Vote, forum: MessagesSquare } as const;
const TONE = {
  amber: "bg-amber-50 text-amber-600 ring-amber-100",
  rose: "bg-rose-50 text-rose-600 ring-rose-100",
  blue: "bg-brand-50 text-brand-600 ring-brand-100",
  green: "bg-emerald-50 text-emerald-600 ring-emerald-100",
  violet: "bg-violet-50 text-violet-600 ring-violet-100",
  sky: "bg-sky-50 text-sky-600 ring-sky-100",
} as const;

/* Admin portals: read-state lives in localStorage so it survives reloads; a tiny store keeps components in sync.
   The member app keeps it in the database instead (`onRead`), so it is the same on every device. */
const listeners = new Set<() => void>();
const keyOf = (scope: string) => `cos-notif-read:${scope}`;
function readSet(scope: string): string {
  try {
    return localStorage.getItem(keyOf(scope)) ?? "[]";
  } catch {
    return "[]";
  }
}
function writeSet(scope: string, ids: string[]) {
  try {
    localStorage.setItem(keyOf(scope), JSON.stringify(ids.slice(-200)));
  } catch {}
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  window.addEventListener("storage", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", l);
  };
};

export function NotificationBell({ items, scope, variant = "admin", allHref, onRead }: { items: NotificationItem[]; scope: string; variant?: "admin" | "app"; allHref?: string; onRead?: (ids: string[]) => Promise<boolean> }) {
  const raw = useSyncExternalStore(subscribe, () => readSet(scope), () => "[]");
  const local: string[] = JSON.parse(raw);
  const [tapped, setTapped] = useState<string[]>([]); // shown as read at once, before the server answers
  const read = new Set<string>(onRead ? [...items.filter((i) => i.read).map((i) => i.id), ...tapped] : local);
  const unread = items.filter((i) => !read.has(i.id));
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Entries read on this phone before the member app kept this in the database: hand them over once.
  useEffect(() => {
    if (!onRead || raw === "[]") return;
    void onRead(JSON.parse(raw)).then((ok) => ok && writeSet(scope, []));
  }, [onRead, raw, scope]);

  const markRead = (ids: string[]) => {
    if (!onRead) return writeSet(scope, [...new Set([...local, ...ids])]);
    setTapped((t) => [...new Set([...t, ...ids])]);
    void onRead(ids).then(() => setTapped((t) => t.filter((id) => !ids.includes(id))));
  };
  const app = variant === "app";

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unread.length ? ` (${unread.length} unread)` : ""}`}
        aria-expanded={open}
        className={cn(
          "relative flex h-9 w-9 items-center justify-center bg-white text-ink shadow-sm ring-1 ring-line transition hover:ring-brand-200 active:scale-95",
          app ? "rounded-xl" : "rounded-xl",
          open && "ring-2 ring-brand-300",
        )}
      >
        <Bell className={cn("h-[18px] w-[18px]", unread.length > 0 && "origin-top animate-[ring_1.6s_ease-in-out_2]")} />
        <CountBadge count={unread.length} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className={cn(
            "animate-pop z-50 overflow-hidden rounded-2xl bg-white shadow-2xl shadow-navy-900/20 ring-1 ring-black/5",
            app ? "fixed left-1/2 top-14 w-[calc(100%-1.5rem)] max-w-[25rem] -translate-x-1/2" : "absolute right-0 top-11 w-[22rem]",
          )}
        >
          <div className="hero-band flex items-center justify-between px-4 py-2.5">
            <div className="relative">
              <p className="text-sm font-bold">Notifications</p>
              <p className="text-[11px] text-white/75">{unread.length ? `${unread.length} unread` : "You're all caught up"}</p>
            </div>
            {unread.length > 0 && (
              <button type="button" onClick={() => markRead(items.map((i) => i.id))} className="relative flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[11px] font-semibold ring-1 ring-inset ring-white/25 hover:bg-white/25">
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <BellOff className="h-5 w-5" />
              </span>
              <p className="text-sm font-semibold text-ink">No notifications</p>
              <p className="text-xs text-muted">Pending payments, meetings and other updates will show up here.</p>
            </div>
          ) : (
            <ul className="thin-scroll max-h-[22rem] divide-y divide-line/70 overflow-y-auto">
              {items.map((n) => {
                const Icon = ICON[n.icon];
                const isNew = !read.has(n.id);
                return (
                  <li key={n.id}>
                    <Link
                      href={n.href}
                      onClick={() => {
                        markRead([n.id]);
                        setOpen(false);
                      }}
                      className={cn("flex gap-3 px-4 py-2.5 transition hover:bg-slate-50", isNew && "bg-brand-50/40")}
                    >
                      <span className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset", TONE[n.tone])}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className={cn("line-clamp-1 text-[13px] text-ink", isNew ? "font-bold" : "font-semibold")}>{n.title}</span>
                          {n.when && <span className="shrink-0 text-[10px] font-medium text-muted">{n.when}</span>}
                        </span>
                        <span className="line-clamp-2 text-xs text-muted">{n.text}</span>
                      </span>
                      {isNew && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-gradient-to-br from-brand-500 to-violet-500" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {allHref && (
            <Link href={allHref} onClick={() => setOpen(false)} className="block border-t border-line bg-slate-50/70 py-2 text-center text-xs font-semibold text-brand-700 hover:bg-slate-100">
              View all
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
