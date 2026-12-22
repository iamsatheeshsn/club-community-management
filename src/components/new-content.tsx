"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { NewCounts, NewModule } from "@/lib/new-content";
import { cn } from "@/lib/format";

const Counts = createContext<NewCounts | null>(null);
const EVERY = 60_000;

/** Keeps the home screen's NEW badges current: checks again when it is opened, comes back into view, and every minute. */
export function NewContent({ url, initial, children }: { url: string; initial: NewCounts; children: ReactNode }) {
  const [latest, setLatest] = useState<NewCounts | null>(null);
  useEffect(() => {
    let gone = false;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(url, { cache: "no-store", redirect: "error" });
        if (res.ok && !gone) setLatest(await res.json());
      } catch {} // offline or signed out: keep what is shown
    };
    // Going back to the home screen can show a saved copy of it, so ask once on arrival too.
    check();
    const timer = setInterval(check, EVERY);
    document.addEventListener("visibilitychange", check);
    return () => {
      gone = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [url]);
  return <Counts value={latest ?? initial}>{children}</Counts>;
}

/** NEW badge in the top-right corner of a home screen card (the card must be `relative`). */
export function NewBadge({ module }: { module: string }) {
  const n = useContext(Counts)?.[module as NewModule] ?? 0;
  if (!n) return null;
  return (
    <span className="animate-pop absolute -right-1 -top-1.5 rounded-full bg-gradient-to-r from-rose-500 to-pink-500 px-2 py-[3px] text-[9px] font-extrabold uppercase leading-none tracking-wider text-white shadow-md shadow-rose-500/40 ring-2 ring-white">
      New<span className="sr-only">: {n} not opened yet</span>
    </span>
  );
}

/** Small red dot in front of the title of an item the member has not opened yet. */
export function NewDot({ show, className }: { show: boolean; className?: string }) {
  if (!show) return null;
  return (
    <span className={cn("mr-1.5 inline-block h-2 w-2 shrink-0 rounded-full bg-gradient-to-br from-rose-500 to-pink-500 align-middle", className)}>
      <span className="sr-only">New: </span>
    </span>
  );
}
