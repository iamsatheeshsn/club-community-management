"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/format";

export type ToastTone = "success" | "error" | "info";
type Item = { id: number; message: string; tone: ToastTone };

const EVENT = "cos-toast";
const COOKIE = "cos_flash";

/** Show a toast from any client component. */
export function toast(message: string, tone: ToastTone = "success") {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { message, tone } }));
}

/** Reads (and clears) a flash message a server action left in the cos_flash cookie. */
function takeFlash(): { message: string; tone: ToastTone } | null {
  const raw = document.cookie.split("; ").find((c) => c.startsWith(`${COOKIE}=`));
  if (!raw) return null;
  document.cookie = `${COOKIE}=; Max-Age=0; path=/`;
  try {
    const v = JSON.parse(decodeURIComponent(raw.slice(COOKIE.length + 1))) as { m?: string; t?: ToastTone };
    return v.m ? { message: v.m, tone: v.t ?? "success" } : null;
  } catch {
    return null;
  }
}

const STYLE: Record<ToastTone, { icon: typeof Info; ring: string; tile: string; bar: string }> = {
  success: { icon: CheckCircle2, ring: "ring-emerald-200", tile: "bg-emerald-500", bar: "bg-emerald-500" },
  error: { icon: AlertTriangle, ring: "ring-rose-200", tile: "bg-rose-500", bar: "bg-rose-500" },
  info: { icon: Info, ring: "ring-brand-200", tile: "bg-brand-600", bar: "bg-brand-600" },
};

let seq = 0;

/** Global toast stack (mounted once in the root layout). */
export function Toaster() {
  const [items, setItems] = useState<Item[]>([]);
  const pathname = usePathname();

  const push = useCallback((message: string, tone: ToastTone) => {
    const id = ++seq;
    setItems((cur) => [...cur.filter((i) => i.message !== message).slice(-2), { id, message, tone }]);
    window.setTimeout(() => setItems((cur) => cur.filter((i) => i.id !== id)), tone === "error" ? 6000 : 4000);
  }, []);

  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ message: string; tone: ToastTone }>).detail;
      if (d?.message) push(d.message, d.tone);
    };
    window.addEventListener(EVENT, on);
    // server actions set the flash cookie; it can arrive with a redirect or a plain refresh, so check briefly and often
    const check = () => {
      const f = takeFlash();
      if (f) push(f.message, f.tone);
    };
    const timer = window.setInterval(check, 400);
    return () => {
      window.removeEventListener(EVENT, on);
      window.clearInterval(timer);
    };
  }, [push]);

  // a redirect lands on a new page: show its flash straight away (deferred so it is not a synchronous state update)
  useEffect(() => {
    const t = window.setTimeout(() => {
      const f = takeFlash();
      if (f) push(f.message, f.tone);
    }, 0);
    return () => window.clearTimeout(t);
  }, [pathname, push]);

  if (!items.length) return null;
  return (
    <div aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 top-3 z-[80] flex flex-col items-center gap-2 px-3 sm:inset-x-auto sm:right-4 sm:top-4 sm:items-end">
      {items.map((t) => {
        const s = STYLE[t.tone];
        return (
          <div key={t.id} role={t.tone === "error" ? "alert" : "status"} className={cn("animate-pop pointer-events-auto relative flex w-full max-w-sm items-center gap-3 overflow-hidden rounded-2xl bg-white/95 py-2.5 pl-2.5 pr-9 shadow-2xl shadow-navy-900/20 ring-1 backdrop-blur", s.ring)}>
            <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-md", s.tile)}>
              <s.icon className="h-[18px] w-[18px]" />
            </span>
            <p className="text-[13px] font-semibold leading-snug text-ink">{t.message}</p>
            <button type="button" onClick={() => setItems((cur) => cur.filter((i) => i.id !== t.id))} aria-label="Dismiss" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted hover:bg-slate-100 hover:text-ink">
              <X className="h-3.5 w-3.5" />
            </button>
            <span className={cn("toast-timer absolute bottom-0 left-0 h-0.5", s.bar)} style={{ animationDuration: t.tone === "error" ? "6s" : "4s" }} />
          </div>
        );
      })}
    </div>
  );
}
